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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      charges: {
        Row: {
          amount: number
          created_at: string
          due_date: string
          id: string
          last_reminder_at: string | null
          last_reminder_type: string | null
          member_id: string | null
          month: number
          platform_id: string | null
          status: string | null
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          due_date: string
          id?: string
          last_reminder_at?: string | null
          last_reminder_type?: string | null
          member_id?: string | null
          month: number
          platform_id?: string | null
          status?: string | null
          user_id?: string
          year: number
        }
        Update: {
          amount?: number
          created_at?: string
          due_date?: string
          id?: string
          last_reminder_at?: string | null
          last_reminder_type?: string | null
          member_id?: string | null
          month?: number
          platform_id?: string | null
          status?: string | null
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "charges_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charges_platform_id_fkey"
            columns: ["platform_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id"]
          },
        ]
      }
      idempotency_keys: {
        Row: {
          created_at: string
          idempotency_key: string
          request_hash: string
          response_body: NonNullable<Json>
          response_status: number
          scope: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          idempotency_key: string
          request_hash: string
          response_body: NonNullable<Json>
          response_status?: number
          scope: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          idempotency_key?: string
          request_hash?: string
          response_body?: NonNullable<Json>
          response_status?: number
          scope?: string
          user_id?: string | null
        }
        Relationships: []
      }
      member_subscriptions: {
        Row: {
          created_at: string
          id: string
          member_id: string
          platform_id: string
          rotation_order: number | null
          share_cost: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          member_id: string
          platform_id: string
          rotation_order?: number | null
          share_cost?: number | null
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          member_id?: string
          platform_id?: string
          rotation_order?: number | null
          share_cost?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_subscriptions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_subscriptions_platform_id_fkey"
            columns: ["platform_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          active: boolean | null
          avatar_url: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          user_id?: string
        }
        Update: {
          active?: boolean | null
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          user_id?: string
        }
        Relationships: []
      }
      payment_history: {
        Row: {
          amount_paid: number
          charge_id: string | null
          created_at: string
          id: string
          method: string | null
          notes: string | null
          payment_date: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paid: number
          charge_id?: string | null
          created_at?: string
          id?: string
          method?: string | null
          notes?: string | null
          payment_date?: string | null
          user_id?: string
        }
        Update: {
          amount_paid?: number
          charge_id?: string | null
          created_at?: string
          id?: string
          method?: string | null
          notes?: string | null
          payment_date?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_history_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "charges"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_links: {
        Row: {
          charge_ids: string[]
          created_at: string
          expires_at: string
          id: string
          member_id: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          charge_ids: string[]
          created_at?: string
          expires_at?: string
          id?: string
          member_id: string
          token: string
          user_id?: string
        }
        Update: {
          charge_ids?: string[]
          created_at?: string
          expires_at?: string
          id?: string
          member_id?: string
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_links_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_proofs: {
        Row: {
          ai_confidence: string | null
          ai_detected_amount: number | null
          ai_detected_date: string | null
          ai_detected_reference: string | null
          ai_notes: string | null
          charge_ids: string[]
          created_at: string
          expected_amount: number
          id: string
          member_id: string
          payment_link_id: string | null
          proof_image_path: string | null
          reference_text: string | null
          reviewed_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_confidence?: string | null
          ai_detected_amount?: number | null
          ai_detected_date?: string | null
          ai_detected_reference?: string | null
          ai_notes?: string | null
          charge_ids: string[]
          created_at?: string
          expected_amount?: number
          id?: string
          member_id: string
          payment_link_id?: string | null
          proof_image_path?: string | null
          reference_text?: string | null
          reviewed_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          ai_confidence?: string | null
          ai_detected_amount?: number | null
          ai_detected_date?: string | null
          ai_detected_reference?: string | null
          ai_notes?: string | null
          charge_ids?: string[]
          created_at?: string
          expected_amount?: number
          id?: string
          member_id?: string
          payment_link_id?: string | null
          proof_image_path?: string | null
          reference_text?: string | null
          reviewed_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_proofs_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_proofs_payment_link_id_fkey"
            columns: ["payment_link_id"]
            isOneToOne: false
            referencedRelation: "payment_links"
            referencedColumns: ["id"]
          },
        ]
      }
      platforms: {
        Row: {
          active_slots: number | null
          billing_cycle: string | null
          cost: number
          created_at: string
          icon_url: string | null
          id: string
          name: string
          payment_strategy: string | null
          total_slots: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_slots?: number | null
          billing_cycle?: string | null
          cost: number
          created_at?: string
          icon_url?: string | null
          id?: string
          name: string
          payment_strategy?: string | null
          total_slots?: number | null
          user_id?: string
        }
        Update: {
          active_slots?: number | null
          billing_cycle?: string | null
          cost?: number
          created_at?: string
          icon_url?: string | null
          id?: string
          name?: string
          payment_strategy?: string | null
          total_slots?: number | null
          user_id?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          breb_key: string | null
          display_name: string | null
          qr_image_url: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          breb_key?: string | null
          display_name?: string | null
          qr_image_url?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          breb_key?: string | null
          display_name?: string | null
          qr_image_url?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_public_payment_details: { Args: { p_token: string }; Returns: Json }
      record_charges_payment: {
        Args: {
          p_charge_ids: string[]
          p_idempotency_key?: string
          p_method?: string
          p_notes?: string
        }
        Returns: number
      }
      resolve_payment_proof: {
        Args: { p_action: string; p_proof_id: string }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
