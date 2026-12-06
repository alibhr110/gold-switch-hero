export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      bot_settings: {
        Row: {
          emergency_stop: boolean
          id: string
          live_enabled: boolean
          max_order_value: number
          max_orders_per_day: number
          max_price_dev_pct: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          emergency_stop?: boolean
          id: string
          live_enabled?: boolean
          max_order_value?: number
          max_orders_per_day?: number
          max_price_dev_pct?: number
          updated_at?: string
        }
        Update: {
          emergency_stop?: boolean
          id?: string
          live_enabled?: boolean
          max_order_value?: number
          max_orders_per_day?: number
          max_price_dev_pct?: number
          updated_at?: string
        }
        Relationships: []
      }
      broker_accounts: {
        Row: {
          active: boolean
          balance: number
          broker: string
          created_at: string
          id: string
          label: string
          last_error: string | null
          last_login_at: string | null
          last_seen_at: string | null
          logged_in: boolean
          password_enc: string
          portfolio: NonNullable<Json>
          tradeable_balance: number
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          balance?: number
          broker?: string
          created_at?: string
          id?: string
          label: string
          last_error?: string | null
          last_login_at?: string | null
          last_seen_at?: string | null
          logged_in?: boolean
          password_enc: string
          portfolio?: NonNullable<Json>
          tradeable_balance?: number
          updated_at?: string
          username: string
        }
        Update: {
          active?: boolean
          balance?: number
          broker?: string
          created_at?: string
          id?: string
          label?: string
          last_error?: string | null
          last_login_at?: string | null
          last_seen_at?: string | null
          logged_in?: boolean
          password_enc?: string
          portfolio?: NonNullable<Json>
          tradeable_balance?: number
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      broker_orders: {
        Row: {
          account_id: string | null
          approved_at: string | null
          broker_order_id: string | null
          created_at: string
          error: string | null
          finished_at: string | null
          id: number
          ledger_applied: boolean
          level_index: number
          needs_approval: boolean
          order_value: number
          position_before: number | null
          price: number
          quantity: number
          raw_response: Json | null
          reserved_value: number
          sent_at: string | null
          side: string
          source: string
          status: string
          strategy_id: string | null
          symbol: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          approved_at?: string | null
          broker_order_id?: string | null
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: number
          ledger_applied?: boolean
          level_index?: number
          needs_approval?: boolean
          order_value?: number
          position_before?: number | null
          price: number
          quantity: number
          raw_response?: Json | null
          reserved_value?: number
          sent_at?: string | null
          side: string
          source: string
          status?: string
          strategy_id?: string | null
          symbol: string
        }
        Update: {
          account_id?: string | null
          approved_at?: string | null
          broker_order_id?: string | null
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: number
          ledger_applied?: boolean
          level_index?: number
          needs_approval?: boolean
          order_value?: number
          position_before?: number | null
          price?: number
          quantity?: number
          raw_response?: Json | null
          reserved_value?: number
          sent_at?: string | null
          side?: string
          source?: string
          status?: string
          strategy_id?: string | null
          symbol?: string
        }
        Relationships: []
      }
      broker_session: {
        Row: {
          id: string
          last_error: string | null
          last_login_at: string | null
          last_seen_at: string | null
          logged_in: boolean
          note: string | null
        }
        ComputedFields: never
        Insert: {
          id: string
          last_error?: string | null
          last_login_at?: string | null
          last_seen_at?: string | null
          logged_in?: boolean
          note?: string | null
        }
        Update: {
          id?: string
          last_error?: string | null
          last_login_at?: string | null
          last_seen_at?: string | null
          logged_in?: boolean
          note?: string | null
        }
        Relationships: []
      }
      capital_flows: {
        Row: {
          amount: number
          id: number
          note: string | null
          strategy_id: string
          t: string
          value_after: number | null
          value_before: number | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          id?: number
          note?: string | null
          strategy_id: string
          t?: string
          value_after?: number | null
          value_before?: number | null
        }
        Update: {
          amount?: number
          id?: number
          note?: string | null
          strategy_id?: string
          t?: string
          value_after?: number | null
          value_before?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "capital_flows_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      cc_snapshot: {
        Row: {
          fetched_at: string
          id: string
          rows: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          fetched_at?: string
          id: string
          rows?: NonNullable<Json>
        }
        Update: {
          fetched_at?: string
          id?: string
          rows?: NonNullable<Json>
        }
        Relationships: []
      }
      ft_state: {
        Row: {
          band_pct: number
          funds: string[]
          holding: string | null
          id: string
          kind: string
          label: string
          last_updated: string | null
          ma_window: number
          ref_symbol: string
          start_ref_price: number | null
          started_at: string | null
          trades: number
          unit_profit: number
          units: number
        }
        ComputedFields: never
        Insert: {
          band_pct?: number
          funds: string[]
          holding?: string | null
          id: string
          kind: string
          label: string
          last_updated?: string | null
          ma_window?: number
          ref_symbol: string
          start_ref_price?: number | null
          started_at?: string | null
          trades?: number
          unit_profit?: number
          units?: number
        }
        Update: {
          band_pct?: number
          funds?: string[]
          holding?: string | null
          id?: string
          kind?: string
          label?: string
          last_updated?: string | null
          ma_window?: number
          ref_symbol?: string
          start_ref_price?: number | null
          started_at?: string | null
          trades?: number
          unit_profit?: number
          units?: number
        }
        Relationships: []
      }
      ft_trades: {
        Row: {
          buy_price: number
          dev_pct: number | null
          from_fund: string | null
          id: number
          sell_price: number | null
          state_id: string
          t: string
          to_fund: string
          units_after: number
          units_before: number | null
        }
        ComputedFields: never
        Insert: {
          buy_price: number
          dev_pct?: number | null
          from_fund?: string | null
          id?: number
          sell_price?: number | null
          state_id: string
          t?: string
          to_fund: string
          units_after: number
          units_before?: number | null
        }
        Update: {
          buy_price?: number
          dev_pct?: number | null
          from_fund?: string | null
          id?: number
          sell_price?: number | null
          state_id?: string
          t?: string
          to_fund?: string
          units_after?: number
          units_before?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ft_trades_state_id_fkey"
            columns: ["state_id"]
            isOneToOne: false
            referencedRelation: "ft_state"
            referencedColumns: ["id"]
          },
        ]
      }
      fund_samples: {
        Row: {
          id: number
          price: number
          symbol: string
          t: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          price: number
          symbol: string
          t?: string
        }
        Update: {
          id?: number
          price?: number
          symbol?: string
          t?: string
        }
        Relationships: []
      }
      fund_universe: {
        Row: {
          active: boolean
          created_at: string
          label: string | null
          symbol: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          label?: string | null
          symbol: string
        }
        Update: {
          active?: boolean
          created_at?: string
          label?: string | null
          symbol?: string
        }
        Relationships: []
      }
      isin_cache: {
        Row: {
          isin: string
          symbol: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          isin: string
          symbol: string
          updated_at?: string
        }
        Update: {
          isin?: string
          symbol?: string
          updated_at?: string
        }
        Relationships: []
      }
      multi_state: {
        Row: {
          band_pct: number
          cash_capital: number
          fee_pct: number
          funds: string[]
          holding: string | null
          id: string
          last_updated: string | null
          ma_window: number
          ref_symbol: string
          sample_interval_sec: number
          start_capital: number
          start_units_ref: number
          units: number
          use_bid_ask: boolean
        }
        ComputedFields: never
        Insert: {
          band_pct?: number
          cash_capital?: number
          fee_pct?: number
          funds: string[]
          holding?: string | null
          id: string
          last_updated?: string | null
          ma_window?: number
          ref_symbol: string
          sample_interval_sec?: number
          start_capital?: number
          start_units_ref?: number
          units?: number
          use_bid_ask?: boolean
        }
        Update: {
          band_pct?: number
          cash_capital?: number
          fee_pct?: number
          funds?: string[]
          holding?: string | null
          id?: string
          last_updated?: string | null
          ma_window?: number
          ref_symbol?: string
          sample_interval_sec?: number
          start_capital?: number
          start_units_ref?: number
          units?: number
          use_bid_ask?: boolean
        }
        Relationships: []
      }
      multi_trades: {
        Row: {
          buy_price: number
          commission: number
          dev_pct: number | null
          from_fund: string | null
          gross_sale: number
          id: number
          new_capital: number
          new_units: number
          sell_price: number
          state_id: string
          t: string
          to_fund: string
          units_sold: number
        }
        ComputedFields: never
        Insert: {
          buy_price: number
          commission?: number
          dev_pct?: number | null
          from_fund?: string | null
          gross_sale?: number
          id?: number
          new_capital: number
          new_units: number
          sell_price?: number
          state_id: string
          t?: string
          to_fund: string
          units_sold?: number
        }
        Update: {
          buy_price?: number
          commission?: number
          dev_pct?: number | null
          from_fund?: string | null
          gross_sale?: number
          id?: number
          new_capital?: number
          new_units?: number
          sell_price?: number
          state_id?: string
          t?: string
          to_fund?: string
          units_sold?: number
        }
        Relationships: [
          {
            foreignKeyName: "multi_trades_state_id_fkey"
            columns: ["state_id"]
            isOneToOne: false
            referencedRelation: "multi_state"
            referencedColumns: ["id"]
          },
        ]
      }
      pair_state: {
        Row: {
          cash_capital: number
          holding: string | null
          last_ask_a: number | null
          last_ask_b: number | null
          last_bid_a: number | null
          last_bid_b: number | null
          last_last_a: number | null
          last_last_b: number | null
          last_updated: string | null
          pair_id: string
          start_units_a: number
          units: number
        }
        ComputedFields: never
        Insert: {
          cash_capital?: number
          holding?: string | null
          last_ask_a?: number | null
          last_ask_b?: number | null
          last_bid_a?: number | null
          last_bid_b?: number | null
          last_last_a?: number | null
          last_last_b?: number | null
          last_updated?: string | null
          pair_id: string
          start_units_a?: number
          units?: number
        }
        Update: {
          cash_capital?: number
          holding?: string | null
          last_ask_a?: number | null
          last_ask_b?: number | null
          last_bid_a?: number | null
          last_bid_b?: number | null
          last_last_a?: number | null
          last_last_b?: number | null
          last_updated?: string | null
          pair_id?: string
          start_units_a?: number
          units?: number
        }
        Relationships: [
          {
            foreignKeyName: "pair_state_pair_id_fkey"
            columns: ["pair_id"]
            isOneToOne: true
            referencedRelation: "pairs"
            referencedColumns: ["id"]
          },
        ]
      }
      pairs: {
        Row: {
          band_pct: number
          created_at: string
          fee_pct: number
          id: string
          label: string
          ma_window: number
          sample_interval_sec: number
          start_capital: number
          symbol_a: string
          symbol_b: string
          use_bid_ask: boolean
        }
        ComputedFields: never
        Insert: {
          band_pct?: number
          created_at?: string
          fee_pct?: number
          id: string
          label: string
          ma_window?: number
          sample_interval_sec?: number
          start_capital?: number
          symbol_a: string
          symbol_b: string
          use_bid_ask?: boolean
        }
        Update: {
          band_pct?: number
          created_at?: string
          fee_pct?: number
          id?: string
          label?: string
          ma_window?: number
          sample_interval_sec?: number
          start_capital?: number
          symbol_a?: string
          symbol_b?: string
          use_bid_ask?: boolean
        }
        Relationships: []
      }
      profiles: {
        Row: {
          approved: boolean
          created_at: string
          email: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          created_at?: string
          email?: string | null
          id: string
        }
        Update: {
          approved?: boolean
          created_at?: string
          email?: string | null
          id?: string
        }
        Relationships: []
      }
      samples: {
        Row: {
          a: number
          b: number
          id: number
          pair_id: string
          ratio: number
          t: string
        }
        ComputedFields: never
        Insert: {
          a: number
          b: number
          id?: number
          pair_id: string
          ratio: number
          t?: string
        }
        Update: {
          a?: number
          b?: number
          id?: number
          pair_id?: string
          ratio?: number
          t?: string
        }
        Relationships: [
          {
            foreignKeyName: "samples_pair_id_fkey"
            columns: ["pair_id"]
            isOneToOne: false
            referencedRelation: "pairs"
            referencedColumns: ["id"]
          },
        ]
      }
      strategies: {
        Row: {
          account_id: string | null
          allocated_capital: number
          allocation_mode: string
          band_pct: number
          bot_name: string | null
          cash_capital: number
          created_at: string
          enabled: boolean
          fee_pct: number
          funds: string[]
          holding: string | null
          id: string
          kind: string
          ma_window: number
          max_order_value: number
          max_orders_per_day: number
          max_price_dev_pct: number
          mode: string
          name: string
          ref_symbol: string | null
          reserved_capital: number
          sample_interval_sec: number
          seed_assets: NonNullable<Json>
          units: number
          updated_at: string
          use_bid_ask: boolean
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          allocated_capital?: number
          allocation_mode?: string
          band_pct?: number
          bot_name?: string | null
          cash_capital?: number
          created_at?: string
          enabled?: boolean
          fee_pct?: number
          funds?: string[]
          holding?: string | null
          id?: string
          kind?: string
          ma_window?: number
          max_order_value?: number
          max_orders_per_day?: number
          max_price_dev_pct?: number
          mode?: string
          name: string
          ref_symbol?: string | null
          reserved_capital?: number
          sample_interval_sec?: number
          seed_assets?: NonNullable<Json>
          units?: number
          updated_at?: string
          use_bid_ask?: boolean
        }
        Update: {
          account_id?: string | null
          allocated_capital?: number
          allocation_mode?: string
          band_pct?: number
          bot_name?: string | null
          cash_capital?: number
          created_at?: string
          enabled?: boolean
          fee_pct?: number
          funds?: string[]
          holding?: string | null
          id?: string
          kind?: string
          ma_window?: number
          max_order_value?: number
          max_orders_per_day?: number
          max_price_dev_pct?: number
          mode?: string
          name?: string
          ref_symbol?: string | null
          reserved_capital?: number
          sample_interval_sec?: number
          seed_assets?: NonNullable<Json>
          units?: number
          updated_at?: string
          use_bid_ask?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "strategies_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "broker_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      strategy_valuations: {
        Row: {
          id: number
          strategy_id: string
          t: string
          value: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          strategy_id: string
          t?: string
          value: number
        }
        Update: {
          id?: number
          strategy_id?: string
          t?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "strategy_valuations_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      symbol_quotes: {
        Row: {
          ask: number | null
          bid: number | null
          close_price: number | null
          fetched_at: string
          last: number | null
          market_cap: number | null
          pct_change: number | null
          symbol: string
          trade_value: number | null
          volume: number | null
        }
        ComputedFields: never
        Insert: {
          ask?: number | null
          bid?: number | null
          close_price?: number | null
          fetched_at?: string
          last?: number | null
          market_cap?: number | null
          pct_change?: number | null
          symbol: string
          trade_value?: number | null
          volume?: number | null
        }
        Update: {
          ask?: number | null
          bid?: number | null
          close_price?: number | null
          fetched_at?: string
          last?: number | null
          market_cap?: number | null
          pct_change?: number | null
          symbol?: string
          trade_value?: number | null
          volume?: number | null
        }
        Relationships: []
      }
      trades: {
        Row: {
          buy_price: number
          commission: number
          from_side: string
          gross_sale: number
          id: number
          new_capital: number
          new_units: number
          pair_id: string
          sell_price: number
          t: string
          to_side: string
          units_sold: number
        }
        ComputedFields: never
        Insert: {
          buy_price: number
          commission: number
          from_side: string
          gross_sale: number
          id?: number
          new_capital: number
          new_units: number
          pair_id: string
          sell_price: number
          t?: string
          to_side: string
          units_sold: number
        }
        Update: {
          buy_price?: number
          commission?: number
          from_side?: string
          gross_sale?: number
          id?: number
          new_capital?: number
          new_units?: number
          pair_id?: string
          sell_price?: number
          t?: string
          to_side?: string
          units_sold?: number
        }
        Relationships: [
          {
            foreignKeyName: "trades_pair_id_fkey"
            columns: ["pair_id"]
            isOneToOne: false
            referencedRelation: "pairs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      reconcile_bot_snapshot: {
        Args: { _account_id: string }
        Returns: undefined
      }
      release_strategy_capital: {
        Args: { _amount: number; _strategy_id: string }
        Returns: undefined
      }
      reserve_strategy_capital: {
        Args: { _amount: number; _strategy_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
