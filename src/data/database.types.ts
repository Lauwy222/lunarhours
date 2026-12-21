export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      monthly_weights: {
        Row: {
          customer_weight: number;
          internal_weight: number;
          month: string;
          pool_cents: number | null;
          private_weight: number;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          customer_weight: number;
          internal_weight: number;
          month: string;
          pool_cents?: number | null;
          private_weight: number;
          updated_at?: string;
          updated_by?: string;
        };
        Update: {
          customer_weight?: number;
          internal_weight?: number;
          month?: string;
          pool_cents?: number | null;
          private_weight?: number;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "monthly_weights_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      monthly_weights_audit: {
        Row: {
          action: string;
          actor_id: string;
          created_at: string;
          id: string;
          month: string;
          new_data: Json | null;
          old_data: Json | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id: string;
          created_at?: string;
          id?: string;
          month: string;
          new_data?: Json | null;
          old_data?: Json | null;
        };
        Update: {
          action?: string;
          actor_id?: string;
          created_at?: string;
          id?: string;
          month?: string;
          new_data?: Json | null;
          old_data?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "monthly_weights_audit_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_role_audit: {
        Row: {
          id: string;
          user_id: string;
          actor_id: string;
          old_role: string;
          new_role: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          actor_id: string;
          old_role: string;
          new_role: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          actor_id?: string;
          old_role?: string;
          new_role?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          display_name: string;
          id: string;
          is_active: boolean;
          role: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          display_name: string;
          id: string;
          is_active?: boolean;
          role?: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          is_active?: boolean;
          role?: string;
        };
        Relationships: [];
      };
      stock_movements: {
        Row: {
          actor_id: string;
          created_at: string;
          delta: number;
          id: string;
          kind: string;
          notes: string | null;
          product_id: string;
          product_name_snapshot: string;
          reverses_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          created_at?: string;
          delta: number;
          id: string;
          kind: string;
          notes?: string | null;
          product_id: string;
          product_name_snapshot: string;
          reverses_id?: string | null;
        };
        Update: {
          actor_id?: string;
          created_at?: string;
          delta?: number;
          id?: string;
          kind?: string;
          notes?: string | null;
          product_id?: string;
          product_name_snapshot?: string;
          reverses_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "stock_movements_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "stock_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_reverses_id_fkey";
            columns: ["reverses_id"];
            isOneToOne: true;
            referencedRelation: "stock_movements";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_products: {
        Row: {
          barcode: string | null;
          category: string;
          catalog_source: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          stock_quantity: number;
          unit: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          barcode?: string | null;
          category?: string;
          catalog_source?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          stock_quantity?: number;
          unit: string;
          updated_at?: string;
        };
        Update: {
          barcode?: string | null;
          category?: string;
          catalog_source?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          stock_quantity?: number;
          unit?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      time_entries: {
        Row: {
          work_order_id: string | null;
          category: string;
          created_at: string;
          customer_reference: string | null;
          description: string;
          ended_at: string;
          id: string;
          notes: string | null;
          started_at: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          work_order_id?: string | null;
          category: string;
          created_at?: string;
          customer_reference?: string | null;
          description: string;
          ended_at: string;
          id?: string;
          notes?: string | null;
          started_at: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          work_order_id?: string | null;
          category?: string;
          created_at?: string;
          customer_reference?: string | null;
          description?: string;
          ended_at?: string;
          id?: string;
          notes?: string | null;
          started_at?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "time_entries_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      time_entry_audit: {
        Row: {
          action: string;
          actor_id: string;
          created_at: string;
          entry_id: string;
          id: string;
          new_data: Json | null;
          old_data: Json | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id: string;
          created_at?: string;
          entry_id: string;
          id?: string;
          new_data?: Json | null;
          old_data?: Json | null;
        };
        Update: {
          action?: string;
          actor_id?: string;
          created_at?: string;
          entry_id?: string;
          id?: string;
          new_data?: Json | null;
          old_data?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "time_entry_audit_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      platform_feed: { Args: Record<never, never>; Returns: Json };
      mcp_account: { Args: {act:string}; Returns: Json };
      orders: { Args: { p_action: string; p_data: Json }; Returns: Json };
      operations: { Args: { p_action: string; p_data: Json }; Returns: Json };
      customer_desk: { Args: { act: string; d: Json }; Returns: Json };
      customer_link: {
        Args: { p_token: string; p_message: string | null };
        Returns: Json;
      };
      crm: { Args: { p_action: string; p_data: Json }; Returns: Json };
      workshop: { Args: { p_action: string; p_data: Json }; Returns: Json };
      agenda_read: { Args: { p_from: string; p_until: string }; Returns: Json };
      agenda_action: {
        Args: { p_action: string; p_data: Json };
        Returns: Json;
      };
      change_member_role: {
        Args: { p_user: string; p_role: string; p_expected_role: string };
        Returns: Database["public"]["Tables"]["profiles"]["Row"];
      };
      update_my_profile: {
        Args: { p_name: string; p_avatar: string };
        Returns: Database["public"]["Tables"]["profiles"]["Row"];
      };
      save_stock_product: {
        Args: {
          p_id: string;
          p_name: string;
          p_unit: string;
          p_active: boolean;
          p_barcode: string;
          p_category: string;
          p_source: string;
        };
        Returns: Database["public"]["Tables"]["stock_products"]["Row"];
      };
      manage_product: {
        Args: {
          p_active: boolean;
          p_id: string;
          p_name: string;
          p_unit: string;
        };
        Returns: {
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          stock_quantity: number;
          unit: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "stock_products";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      move_stock: {
        Args: {
          p_delta: number;
          p_id: string;
          p_kind: string;
          p_notes?: string;
          p_product: string;
          p_reverses?: string;
        };
        Returns: {
          actor_id: string;
          created_at: string;
          delta: number;
          id: string;
          kind: string;
          notes: string | null;
          product_id: string;
          product_name_snapshot: string;
          reverses_id: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "stock_movements";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      stock_report: {
        Args: { p_month: string };
        Returns: {
          added: number;
          consumed: number;
          product_id: string;
          product_name: string;
          unit: string;
          user_id: string;
        }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
