export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      app_config: {
        Row: {
          key: string;
          updated_at: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          action: string;
          created_at: string;
          id: number;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          created_at?: string;
          id?: never;
          user_id?: string | null;
        };
        Update: {
          action?: string;
          created_at?: string;
          id?: never;
          user_id?: string | null;
        };
        Relationships: [];
      };
      entitlements: {
        Row: {
          expires_at: string | null;
          tier: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          expires_at?: string | null;
          tier?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          expires_at?: string | null;
          tier?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'entitlements_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          analytics_opt_in: boolean;
          created_at: string;
          currency: string;
          id: string;
          locale: string;
          suggestions_opt_in: boolean;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          analytics_opt_in?: boolean;
          created_at?: string;
          currency?: string;
          id: string;
          locale?: string;
          suggestions_opt_in?: boolean;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          analytics_opt_in?: boolean;
          created_at?: string;
          currency?: string;
          id?: string;
          locale?: string;
          suggestions_opt_in?: boolean;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      push_tokens: {
        Row: {
          created_at: string;
          platform: string;
          token: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          platform: string;
          token: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          platform?: string;
          token?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      recommendations: {
        Row: {
          acted_at: string | null;
          confidence: string;
          created_at: string;
          feedback_reason: string | null;
          id: string;
          reasons: NonNullable<Json>;
          rule_version: string;
          snoozed_until: string | null;
          status: string;
          subscription_id: string | null;
          target_plan_id: string | null;
          type: string;
          user_id: string;
          yearly_impact_cents: number;
        };
        ComputedFields: never;
        Insert: {
          acted_at?: string | null;
          confidence: string;
          created_at?: string;
          feedback_reason?: string | null;
          id: string;
          reasons: NonNullable<Json>;
          rule_version: string;
          snoozed_until?: string | null;
          status?: string;
          subscription_id?: string | null;
          target_plan_id?: string | null;
          type: string;
          user_id: string;
          yearly_impact_cents: number;
        };
        Update: {
          acted_at?: string | null;
          confidence?: string;
          created_at?: string;
          feedback_reason?: string | null;
          id?: string;
          reasons?: NonNullable<Json>;
          rule_version?: string;
          snoozed_until?: string | null;
          status?: string;
          subscription_id?: string | null;
          target_plan_id?: string | null;
          type?: string;
          user_id?: string;
          yearly_impact_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'recommendations_subscription_id_user_id_fkey';
            columns: ['subscription_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'subscriptions';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'recommendations_target_plan_id_fkey';
            columns: ['target_plan_id'];
            isOneToOne: false;
            referencedRelation: 'service_plans';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recommendations_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      service_plans: {
        Row: {
          active: boolean;
          amount_cents: number;
          bundle_includes: string[];
          currency: string;
          cycle: string;
          features: NonNullable<Json>;
          id: string;
          last_verified_at: string;
          name: string;
          price_excludes_tax: boolean;
          region: string;
          service_id: string;
          source_url: string | null;
          tier_rank: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          amount_cents: number;
          bundle_includes?: string[];
          currency: string;
          cycle: string;
          features?: NonNullable<Json>;
          id: string;
          last_verified_at: string;
          name: string;
          price_excludes_tax?: boolean;
          region: string;
          service_id: string;
          source_url?: string | null;
          tier_rank: number;
        };
        Update: {
          active?: boolean;
          amount_cents?: number;
          bundle_includes?: string[];
          currency?: string;
          cycle?: string;
          features?: NonNullable<Json>;
          id?: string;
          last_verified_at?: string;
          name?: string;
          price_excludes_tax?: boolean;
          region?: string;
          service_id?: string;
          source_url?: string | null;
          tier_rank?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'service_plans_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services_catalog';
            referencedColumns: ['id'];
          },
        ];
      };
      services_catalog: {
        Row: {
          android_package: string | null;
          billed_via: string | null;
          cancel_steps: Json | null;
          cancel_url_en: string | null;
          cancel_url_fr: string | null;
          category: string;
          id: string;
          logo_url: string | null;
          manage_plan_url_en: string | null;
          manage_plan_url_fr: string | null;
          name: string;
          regions: string[];
          usage_measurable: string;
        };
        ComputedFields: never;
        Insert: {
          android_package?: string | null;
          billed_via?: string | null;
          cancel_steps?: Json | null;
          cancel_url_en?: string | null;
          cancel_url_fr?: string | null;
          category: string;
          id: string;
          logo_url?: string | null;
          manage_plan_url_en?: string | null;
          manage_plan_url_fr?: string | null;
          name: string;
          regions?: string[];
          usage_measurable?: string;
        };
        Update: {
          android_package?: string | null;
          billed_via?: string | null;
          cancel_steps?: Json | null;
          cancel_url_en?: string | null;
          cancel_url_fr?: string | null;
          category?: string;
          id?: string;
          logo_url?: string | null;
          manage_plan_url_en?: string | null;
          manage_plan_url_fr?: string | null;
          name?: string;
          regions?: string[];
          usage_measurable?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          amount_cents: number;
          billing_anchor: string;
          created_at: string;
          currency: string;
          custom_name: string | null;
          cycle: string;
          cycle_days: number | null;
          deleted_at: string | null;
          essential: boolean;
          id: string;
          included_via: string | null;
          is_trial: boolean;
          needs: Json | null;
          next_renewal: string;
          plan_id: string | null;
          reminder_days: number[];
          service_id: string | null;
          source: string;
          status: string;
          trial_ends: string | null;
          updated_at: string;
          usage_status: string;
          user_id: string;
          value_rating: number | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          billing_anchor: string;
          created_at?: string;
          currency: string;
          custom_name?: string | null;
          cycle: string;
          cycle_days?: number | null;
          deleted_at?: string | null;
          essential?: boolean;
          id: string;
          included_via?: string | null;
          is_trial?: boolean;
          needs?: Json | null;
          next_renewal: string;
          plan_id?: string | null;
          reminder_days?: number[];
          service_id?: string | null;
          source?: string;
          status?: string;
          trial_ends?: string | null;
          updated_at?: string;
          usage_status?: string;
          user_id: string;
          value_rating?: number | null;
        };
        Update: {
          amount_cents?: number;
          billing_anchor?: string;
          created_at?: string;
          currency?: string;
          custom_name?: string | null;
          cycle?: string;
          cycle_days?: number | null;
          deleted_at?: string | null;
          essential?: boolean;
          id?: string;
          included_via?: string | null;
          is_trial?: boolean;
          needs?: Json | null;
          next_renewal?: string;
          plan_id?: string | null;
          reminder_days?: number[];
          service_id?: string | null;
          source?: string;
          status?: string;
          trial_ends?: string | null;
          updated_at?: string;
          usage_status?: string;
          user_id?: string;
          value_rating?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'service_plans';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'subscriptions_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services_catalog';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'subscriptions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      usage_checkins: {
        Row: {
          checked_at: string;
          frequency: string;
          id: string;
          subscription_id: string;
          user_id: string;
          value_rating: number | null;
        };
        ComputedFields: never;
        Insert: {
          checked_at?: string;
          frequency: string;
          id: string;
          subscription_id: string;
          user_id: string;
          value_rating?: number | null;
        };
        Update: {
          checked_at?: string;
          frequency?: string;
          id?: string;
          subscription_id?: string;
          user_id?: string;
          value_rating?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'usage_checkins_subscription_id_user_id_fkey';
            columns: ['subscription_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'subscriptions';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'usage_checkins_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      delete_account: { Args: Record<PropertyKey, never>; Returns: undefined };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
