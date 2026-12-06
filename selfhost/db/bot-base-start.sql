-- خرید آغازین مستقل هر ربات؛ رزرو نقد و تأیید از پرتفوی واقعی
ALTER TABLE public.broker_orders ADD COLUMN IF NOT EXISTS position_before numeric,
  ADD COLUMN IF NOT EXISTS reserved_value numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ledger_applied boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.enqueue_bot_order(_strategy_id uuid, _symbol text, _side text, _quantity numeric, _price numeric, _source text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.strategies%ROWTYPE; a public.broker_accounts%ROWTYPE; cfg public.bot_settings%ROWTYPE; qty numeric; cost numeric; before_qty numeric; oid bigint; seed_qty numeric; sold_qty numeric;
BEGIN
  SELECT * INTO cfg FROM public.bot_settings WHERE id='main' FOR UPDATE;
  IF NOT FOUND OR NOT cfg.live_enabled OR cfg.emergency_stop THEN RETURN NULL; END IF;
  SELECT * INTO s FROM public.strategies WHERE id=_strategy_id FOR UPDATE;
  IF NOT FOUND OR NOT s.enabled OR s.account_id IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO a FROM public.broker_accounts WHERE id=s.account_id FOR UPDATE;
  IF NOT FOUND OR NOT a.active OR NOT a.logged_in OR a.last_seen_at IS NULL OR a.last_seen_at < now()-interval '3 minutes' THEN RETURN NULL; END IF;
  IF _side NOT IN ('buy','sell') OR _price <= 0 OR _quantity < 1 THEN RETURN NULL; END IF;
  -- فروش اولیه تنها برای حجم تخصیص‌یافته و هنوز نقدنشده مجاز است.
  IF _source NOT LIKE 'bot:liquidate:%' AND NOT (_symbol=ANY(s.funds)) THEN RETURN NULL; END IF;
  IF _source NOT LIKE 'bot:liquidate:%' AND NOT EXISTS(SELECT 1 FROM public.symbol_quotes WHERE symbol=_symbol AND fetched_at >= now()-interval '6 minutes' AND CASE WHEN _side='buy' THEN ask ELSE bid END > 0) THEN RETURN NULL; END IF;
  IF _source LIKE 'bot:liquidate:%' THEN
    IF _side<>'sell' OR s.allocation_mode<>'assets' THEN RETURN NULL; END IF;
    SELECT COALESCE(sum(floor((p->>'units')::numeric)),0) INTO seed_qty
      FROM jsonb_array_elements(s.seed_assets) p WHERE p->>'symbol'=_symbol AND (p->>'units')::numeric>0;
    SELECT COALESCE(sum(quantity),0) INTO sold_qty FROM public.broker_orders
      WHERE strategy_id=s.id AND symbol=_symbol AND source LIKE 'bot:liquidate:%'
        AND side='sell' AND status='filled' AND ledger_applied;
    IF seed_qty-sold_qty < 1 OR _quantity>seed_qty-sold_qty THEN RETURN NULL; END IF;
  END IF;
  IF EXISTS(SELECT 1 FROM public.broker_orders WHERE account_id=s.account_id AND (status IN ('pending','sent') OR (source LIKE 'bot:%' AND status='filled' AND NOT ledger_applied))) THEN RETURN NULL; END IF;
  IF (SELECT count(*) FROM public.broker_orders WHERE created_at >= date_trunc('day',now())) >= cfg.max_orders_per_day THEN RETURN NULL; END IF;
  IF (SELECT count(*) FROM public.broker_orders WHERE strategy_id=s.id AND created_at >= date_trunc('day',now())) >= s.max_orders_per_day THEN RETURN NULL; END IF;
  qty := floor(LEAST(_quantity,floor(LEAST(cfg.max_order_value,s.max_order_value)/_price)));
  IF _side='buy' THEN qty := LEAST(qty,floor(LEAST(GREATEST(s.cash_capital-s.reserved_capital,0),a.tradeable_balance)/(_price*1.0012)));
  ELSIF _source NOT LIKE 'bot:liquidate:%' THEN qty := LEAST(qty,s.units); END IF;
  IF qty < 1 THEN RETURN NULL; END IF;
  SELECT COALESCE(sum((p->>'quantity')::numeric),0) INTO before_qty FROM jsonb_array_elements(a.portfolio) p WHERE p->>'symbol'=_symbol;
  IF _side='sell' AND before_qty < qty THEN RETURN NULL; END IF;
  cost := CASE WHEN _side='buy' THEN qty*_price*1.0012 ELSE 0 END;
  INSERT INTO public.broker_orders(source,strategy_id,account_id,needs_approval,symbol,side,quantity,price,order_value,status,position_before,reserved_value)
  VALUES(_source,s.id,s.account_id,s.mode<>'auto',_symbol,_side,qty,_price,qty*_price,'pending',before_qty,cost) RETURNING id INTO oid;
  UPDATE public.strategies SET reserved_capital=reserved_capital+cost WHERE id=s.id;
  RETURN oid;
END; $$;
REVOKE ALL ON FUNCTION public.enqueue_bot_order(uuid,text,text,numeric,numeric,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_bot_order(uuid,text,text,numeric,numeric,text) TO service_role;

CREATE OR REPLACE FUNCTION public.reconcile_bot_snapshot(_account_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.broker_orders%ROWTYPE; a public.broker_accounts%ROWTYPE; actual numeric; confirmed numeric;
BEGIN
  SELECT * INTO a FROM public.broker_accounts WHERE id=_account_id FOR UPDATE;
  FOR o IN SELECT * FROM public.broker_orders WHERE account_id=_account_id AND source LIKE 'bot:%' AND NOT ledger_applied AND status IN ('sent','filled') FOR UPDATE LOOP
    -- ثبت یا وضعیت قدیمی بدون شناسه واقعی کارگزاری، مدرک اجرا نیست.
    IF NULLIF(BTRIM(o.broker_order_id),'') IS NULL
       OR o.broker_order_id ILIKE '%DRY-RUN%'
       OR o.broker_order_id ~* '(^|[,[:space:]])ok(@|$)' THEN CONTINUE; END IF;
    SELECT COALESCE(sum((p->>'quantity')::numeric),0) INTO actual FROM jsonb_array_elements(a.portfolio) p WHERE p->>'symbol'=o.symbol;
    confirmed := CASE WHEN o.side='buy' THEN actual-o.position_before ELSE o.position_before-actual END;
    IF confirmed < o.quantity OR o.position_before IS NULL THEN CONTINUE; END IF;
    IF o.side='buy' THEN
      UPDATE public.strategies SET holding=o.symbol,units=units+o.quantity,cash_capital=GREATEST(cash_capital-o.order_value*1.0012,0),reserved_capital=GREATEST(reserved_capital-o.reserved_value,0),updated_at=now() WHERE id=o.strategy_id;
    ELSIF o.source LIKE 'bot:liquidate:%' THEN
      UPDATE public.strategies SET cash_capital=cash_capital+o.order_value*0.9988,updated_at=now() WHERE id=o.strategy_id;
    ELSE
      UPDATE public.strategies SET units=GREATEST(units-o.quantity,0),holding=CASE WHEN units<=o.quantity THEN NULL ELSE holding END,cash_capital=cash_capital+o.order_value*0.9988,updated_at=now() WHERE id=o.strategy_id;
    END IF;
    UPDATE public.broker_orders SET status='filled',ledger_applied=true,finished_at=now() WHERE id=o.id;
  END LOOP;
END; $$;
REVOKE ALL ON FUNCTION public.reconcile_bot_snapshot(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_bot_snapshot(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.release_bot_order_reservation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.source LIKE 'bot:%' AND NEW.status IN ('failed','canceled') AND NOT OLD.ledger_applied THEN
    UPDATE public.strategies SET reserved_capital=GREATEST(reserved_capital-OLD.reserved_value,0) WHERE id=OLD.strategy_id;
    NEW.ledger_applied := true;
  END IF;
  RETURN NEW;
END; $$;
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='release_bot_order_reservation' AND tgrelid='public.broker_orders'::regclass) THEN
    CREATE TRIGGER release_bot_order_reservation BEFORE UPDATE OF status ON public.broker_orders FOR EACH ROW EXECUTE FUNCTION public.release_bot_order_reservation();
  END IF;
END; $$;
NOTIFY pgrst,'reload schema';

-- تأیید دستی نمی‌تواند بیشتر از رزرو نقد و سقف ریسک خرج کند.
CREATE OR REPLACE FUNCTION public.validate_bot_order_edit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.strategies%ROWTYPE; cfg public.bot_settings%ROWTYPE;
BEGIN
  IF OLD.source LIKE 'bot:%' AND (NEW.quantity<>OLD.quantity OR NEW.price<>OLD.price) THEN
    IF OLD.status<>'pending' OR NOT OLD.needs_approval THEN RAISE EXCEPTION 'ویرایش سفارش در حال اجرا مجاز نیست'; END IF;
    SELECT * INTO s FROM public.strategies WHERE id=OLD.strategy_id;
    SELECT * INTO cfg FROM public.bot_settings WHERE id='main';
    IF NEW.quantity<1 OR NEW.quantity<>floor(NEW.quantity) OR NEW.price<=0 THEN RAISE EXCEPTION 'حجم یا قیمت نامعتبر است'; END IF;
    NEW.order_value := NEW.quantity*NEW.price;
    IF NEW.order_value>LEAST(cfg.max_order_value,s.max_order_value) OR (NEW.side='buy' AND NEW.order_value*1.0012>OLD.reserved_value) OR (NEW.side='sell' AND NEW.quantity>OLD.quantity) THEN RAISE EXCEPTION 'سفارش بیشتر از سرمایه رزروشده یا سقف مجاز است'; END IF;
  END IF;
  RETURN NEW;
END; $$;
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='validate_bot_order_edit' AND tgrelid='public.broker_orders'::regclass) THEN
    CREATE TRIGGER validate_bot_order_edit BEFORE UPDATE OF quantity,price ON public.broker_orders FOR EACH ROW EXECUTE FUNCTION public.validate_bot_order_edit();
  END IF;
END; $$;