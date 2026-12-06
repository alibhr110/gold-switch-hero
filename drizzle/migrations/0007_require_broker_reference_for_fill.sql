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