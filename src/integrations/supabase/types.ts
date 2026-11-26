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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_credential: {
        Row: {
          id: number
          passcode_hash: string
          salt: string
          updated_at: string
        }
        Insert: {
          id?: number
          passcode_hash: string
          salt: string
          updated_at?: string
        }
        Update: {
          id?: number
          passcode_hash?: string
          salt?: string
          updated_at?: string
        }
        Relationships: []
      }
      cast_members: {
        Row: {
          character: string | null
          id: string
          name: string
          role: string
          title_id: string
        }
        Insert: {
          character?: string | null
          id?: string
          name: string
          role: string
          title_id: string
        }
        Update: {
          character?: string | null
          id?: string
          name?: string
          role?: string
          title_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cast_members_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "titles"
            referencedColumns: ["id"]
          },
        ]
      }
      collections: {
        Row: {
          created_at: string
          description: string
          id: string
          name: string
          position: number
          title_ids: string[]
        }
        Insert: {
          created_at?: string
          description?: string
          id?: string
          name: string
          position?: number
          title_ids?: string[]
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          name?: string
          position?: number
          title_ids?: string[]
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      provider_settings: {
        Row: {
          api_key: string | null
          enabled: boolean
          priority: number
          provider: string
          updated_at: string
        }
        Insert: {
          api_key?: string | null
          enabled?: boolean
          priority?: number
          provider: string
          updated_at?: string
        }
        Update: {
          api_key?: string | null
          enabled?: boolean
          priority?: number
          provider?: string
          updated_at?: string
        }
        Relationships: []
      }
      stream_mirrors: {
        Row: {
          active: boolean
          created_at: string
          id: string
          label: string
          priority: number
          title_id: string
          url: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          label?: string
          priority?: number
          title_id: string
          url: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          label?: string
          priority?: number
          title_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "stream_mirrors_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "titles"
            referencedColumns: ["id"]
          },
        ]
      }
      subtitle_tracks: {
        Row: {
          created_at: string
          id: string
          label: string
          lang: string
          title_id: string
          vtt: string
        }
        Insert: {
          created_at?: string
          id?: string
          label: string
          lang: string
          title_id: string
          vtt: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          lang?: string
          title_id?: string
          vtt?: string
        }
        Relationships: [
          {
            foreignKeyName: "subtitle_tracks_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "titles"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_logs: {
        Row: {
          action: string
          actor: string
          created_at: string
          detail: string | null
          id: string
        }
        Insert: {
          action: string
          actor?: string
          created_at?: string
          detail?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor?: string
          created_at?: string
          detail?: string | null
          id?: string
        }
        Relationships: []
      }
      titles: {
        Row: {
          backdrop_url: string | null
          categories: string[]
          created_at: string
          external_ids: Json
          featured: boolean
          id: string
          language: string
          locked: boolean
          media_type: string
          origin_country: string
          poster_url: string | null
          rating: number
          runtime_minutes: number
          slug: string
          source_provider: string
          synopsis: string
          title: string
          trailer_url: string | null
          updated_at: string
          video_url: string | null
          year: number
        }
        Insert: {
          backdrop_url?: string | null
          categories?: string[]
          created_at?: string
          external_ids?: Json
          featured?: boolean
          id: string
          language?: string
          locked?: boolean
          media_type?: string
          origin_country?: string
          poster_url?: string | null
          rating?: number
          runtime_minutes?: number
          slug: string
          source_provider?: string
          synopsis?: string
          title: string
          trailer_url?: string | null
          updated_at?: string
          video_url?: string | null
          year: number
        }
        Update: {
          backdrop_url?: string | null
          categories?: string[]
          created_at?: string
          external_ids?: Json
          featured?: boolean
          id?: string
          language?: string
          locked?: boolean
          media_type?: string
          origin_country?: string
          poster_url?: string | null
          rating?: number
          runtime_minutes?: number
          slug?: string
          source_provider?: string
          synopsis?: string
          title?: string
          trailer_url?: string | null
          updated_at?: string
          video_url?: string | null
          year?: number
        }
        Relationships: []
      }
      watch_history: {
        Row: {
          duration_sec: number
          position_sec: number
          profile_id: string
          title_id: string
          updated_at: string
        }
        Insert: {
          duration_sec?: number
          position_sec?: number
          profile_id: string
          title_id: string
          updated_at?: string
        }
        Update: {
          duration_sec?: number
          position_sec?: number
          profile_id?: string
          title_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "watch_history_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "titles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
