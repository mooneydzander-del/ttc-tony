/**
 * GENERATED from the Supabase schema `app` (projects tc-tacos and tc-tacos-demo share one schema) — do not edit by hand.
 * Regenerate after every migration (Supabase type generator, schema "app").
 * Note: the database drivers return int8 as number, timestamptz as ISO strings
 * and date as YYYY-MM-DD strings, matching these types (see server/db/client.ts).
 */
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
    PostgrestVersion: "17.1"
  }
  app: {
    Tables: {
      add_ons: {
        Row: {
          created_at: string
          description_en: string | null
          description_es: string | null
          id: string
          is_active: boolean
          is_approved: boolean
          name_en: string
          name_es: string
          price_cents: number | null
          pricing_unit: string
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description_en?: string | null
          description_es?: string | null
          id?: string
          is_active?: boolean
          is_approved?: boolean
          name_en: string
          name_es: string
          price_cents?: number | null
          pricing_unit?: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description_en?: string | null
          description_es?: string | null
          id?: string
          is_active?: boolean
          is_approved?: boolean
          name_en?: string
          name_es?: string
          price_cents?: number | null
          pricing_unit?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      announcements: {
        Row: {
          created_at: string
          cta_label_en: string | null
          cta_label_es: string | null
          cta_url: string | null
          ends_at: string | null
          id: string
          message_en: string | null
          message_es: string | null
          starts_at: string | null
          status: string
          title_en: string | null
          title_es: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cta_label_en?: string | null
          cta_label_es?: string | null
          cta_url?: string | null
          ends_at?: string | null
          id?: string
          message_en?: string | null
          message_es?: string | null
          starts_at?: string | null
          status?: string
          title_en?: string | null
          title_es?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          cta_label_en?: string | null
          cta_label_es?: string | null
          cta_url?: string | null
          ends_at?: string | null
          id?: string
          message_en?: string | null
          message_es?: string | null
          starts_at?: string | null
          status?: string
          title_en?: string | null
          title_es?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      audit_records: {
        Row: {
          action: string
          actor_id: string | null
          actor_type: string
          changed: string[] | null
          id: number
          new_data: Json | null
          occurred_at: string
          old_data: Json | null
          record_id: string | null
          request_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_type?: string
          changed?: string[] | null
          id?: never
          new_data?: Json | null
          occurred_at?: string
          old_data?: Json | null
          record_id?: string | null
          request_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_type?: string
          changed?: string[] | null
          id?: never
          new_data?: Json | null
          occurred_at?: string
          old_data?: Json | null
          record_id?: string | null
          request_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      auth_events: {
        Row: {
          event: string
          id: number
          ip: unknown
          occurred_at: string
          request_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          event: string
          id?: never
          ip?: unknown
          occurred_at?: string
          request_id?: string | null
          user_id?: string | null
        }
        Update: {
          event?: string
          id?: never
          ip?: unknown
          occurred_at?: string
          request_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "auth_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_events: {
        Row: {
          aggregate_id: string | null
          aggregate_type: string
          attempts: number
          available_at: string
          created_at: string
          event_type: string
          id: string
          idempotency_key: string
          last_error: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aggregate_id?: string | null
          aggregate_type: string
          attempts?: number
          available_at?: string
          created_at?: string
          event_type: string
          id?: string
          idempotency_key: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          aggregate_id?: string | null
          aggregate_type?: string
          attempts?: number
          available_at?: string
          created_at?: string
          event_type?: string
          id?: string
          idempotency_key?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      availability_blocks: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          period: unknown
          reason: string | null
          scope: string
          staff_id: string | null
          truck_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          period: unknown
          reason?: string | null
          scope: string
          staff_id?: string | null
          truck_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          period?: unknown
          reason?: string | null
          scope?: string
          staff_id?: string | null
          truck_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "availability_blocks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "availability_blocks_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "availability_blocks_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "trucks"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          booking_no: number
          cancel_reason: string | null
          cancelled_at: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          customer_id: string
          deposit_cents: number
          event_date: string
          event_ends_at: string
          event_starts_at: string
          event_type: string | null
          guest_count: number | null
          id: string
          notes: string | null
          package_id: string | null
          quote_id: string | null
          request_id: string | null
          status: string
          total_cents: number | null
          updated_at: string
          venue_address: string | null
          venue_city: string | null
          venue_name: string | null
        }
        ComputedFields: never
        Insert: {
          booking_no?: never
          cancel_reason?: string | null
          cancelled_at?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          customer_id: string
          deposit_cents?: number
          event_date: string
          event_ends_at: string
          event_starts_at: string
          event_type?: string | null
          guest_count?: number | null
          id?: string
          notes?: string | null
          package_id?: string | null
          quote_id?: string | null
          request_id?: string | null
          status?: string
          total_cents?: number | null
          updated_at?: string
          venue_address?: string | null
          venue_city?: string | null
          venue_name?: string | null
        }
        Update: {
          booking_no?: never
          cancel_reason?: string | null
          cancelled_at?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          customer_id?: string
          deposit_cents?: number
          event_date?: string
          event_ends_at?: string
          event_starts_at?: string
          event_type?: string | null
          guest_count?: number | null
          id?: string
          notes?: string | null
          package_id?: string | null
          quote_id?: string | null
          request_id?: string | null
          status?: string
          total_cents?: number | null
          updated_at?: string
          venue_address?: string | null
          venue_city?: string | null
          venue_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: true
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "customer_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      business_settings: {
        Row: {
          business_hours: Json | null
          business_name: string
          created_at: string
          currency: string
          default_language: string
          deposit_cents: number
          facebook_url: string | null
          hold_duration_minutes: number | null
          id: boolean
          instagram_url: string | null
          max_events_per_day: number
          operating_status: string
          public_email: string | null
          public_phone: string | null
          service_area: string[]
          status_message_en: string | null
          status_message_es: string | null
          status_resumes_on: string | null
          timezone: string
          truck_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_hours?: Json | null
          business_name?: string
          created_at?: string
          currency?: string
          default_language?: string
          deposit_cents?: number
          facebook_url?: string | null
          hold_duration_minutes?: number | null
          id?: boolean
          instagram_url?: string | null
          max_events_per_day?: number
          operating_status?: string
          public_email?: string | null
          public_phone?: string | null
          service_area?: string[]
          status_message_en?: string | null
          status_message_es?: string | null
          status_resumes_on?: string | null
          timezone?: string
          truck_count?: number
          updated_at?: string
        }
        Update: {
          business_hours?: Json | null
          business_name?: string
          created_at?: string
          currency?: string
          default_language?: string
          deposit_cents?: number
          facebook_url?: string | null
          hold_duration_minutes?: number | null
          id?: boolean
          instagram_url?: string | null
          max_events_per_day?: number
          operating_status?: string
          public_email?: string | null
          public_phone?: string | null
          service_area?: string[]
          status_message_en?: string | null
          status_message_es?: string | null
          status_resumes_on?: string | null
          timezone?: string
          truck_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      contracts: {
        Row: {
          booking_id: string
          created_at: string
          document_path: string | null
          document_sha256: string | null
          id: string
          sent_at: string | null
          signed_at: string | null
          signer_ip: unknown
          signer_name: string | null
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          document_path?: string | null
          document_sha256?: string | null
          id?: string
          sent_at?: string | null
          signed_at?: string | null
          signer_ip?: unknown
          signer_name?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          booking_id?: string
          created_at?: string
          document_path?: string | null
          document_sha256?: string | null
          id?: string
          sent_at?: string | null
          signed_at?: string | null
          signer_ip?: unknown
          signer_name?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "contracts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "staff_assignments"
            referencedColumns: ["booking_id"]
          },
        ]
      }
      customer_requests: {
        Row: {
          created_at: string
          customer_id: string
          event_date: string | null
          event_type: string | null
          guest_count: number | null
          id: string
          language: string
          message: string | null
          package_id: string | null
          source: string
          status: string
          updated_at: string
          venue_address: string | null
          venue_city: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          event_date?: string | null
          event_type?: string | null
          guest_count?: number | null
          id?: string
          language?: string
          message?: string | null
          package_id?: string | null
          source: string
          status?: string
          updated_at?: string
          venue_address?: string | null
          venue_city?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string
          event_date?: string | null
          event_type?: string | null
          guest_count?: number | null
          id?: string
          language?: string
          message?: string | null
          package_id?: string | null
          source?: string
          status?: string
          updated_at?: string
          venue_address?: string | null
          venue_city?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_requests_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          notes: string | null
          phone: string | null
          preferred_language: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          notes?: string | null
          phone?: string | null
          preferred_language?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          notes?: string | null
          phone?: string | null
          preferred_language?: string
          updated_at?: string
        }
        Relationships: []
      }
      environment: {
        Row: {
          created_at: string
          id: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          name: string
        }
        Update: {
          created_at?: string
          id?: boolean
          name?: string
        }
        Relationships: []
      }
      faq_items: {
        Row: {
          answer_en: string
          answer_es: string
          category: string
          created_at: string
          event_slug: string | null
          home_order: number | null
          id: string
          is_published: boolean
          question_en: string
          question_es: string
          show_chat: boolean
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_en: string
          answer_es: string
          category: string
          created_at?: string
          event_slug?: string | null
          home_order?: number | null
          id?: string
          is_published?: boolean
          question_en: string
          question_es: string
          show_chat?: boolean
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          answer_en?: string
          answer_es?: string
          category?: string
          created_at?: string
          event_slug?: string | null
          home_order?: number | null
          id?: string
          is_published?: boolean
          question_en?: string
          question_es?: string
          show_chat?: boolean
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      integration_settings: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          display_name: string
          mode: string
          notes: string | null
          provider: string
          secret_env_var: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          display_name: string
          mode?: string
          notes?: string | null
          provider: string
          secret_env_var?: string | null
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          display_name?: string
          mode?: string
          notes?: string | null
          provider?: string
          secret_env_var?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      menu_categories: {
        Row: {
          blurb_en: string | null
          blurb_es: string | null
          created_at: string
          id: string
          is_active: boolean
          name_en: string
          name_es: string
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blurb_en?: string | null
          blurb_es?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name_en: string
          name_es: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          blurb_en?: string | null
          blurb_es?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name_en?: string
          name_es?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      menu_items: {
        Row: {
          category_id: string
          catering_eligible: boolean
          created_at: string
          description_en: string | null
          description_es: string | null
          dietary_labels: string[]
          id: string
          image_alt_en: string | null
          image_alt_es: string | null
          image_base: string | null
          ingredients_en: string | null
          ingredients_es: string | null
          is_active: boolean
          name_en: string
          name_es: string
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          catering_eligible?: boolean
          created_at?: string
          description_en?: string | null
          description_es?: string | null
          dietary_labels?: string[]
          id?: string
          image_alt_en?: string | null
          image_alt_es?: string | null
          image_base?: string | null
          ingredients_en?: string | null
          ingredients_es?: string | null
          is_active?: boolean
          name_en: string
          name_es: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          category_id?: string
          catering_eligible?: boolean
          created_at?: string
          description_en?: string | null
          description_es?: string | null
          dietary_labels?: string[]
          id?: string
          image_alt_en?: string | null
          image_alt_es?: string | null
          image_base?: string | null
          ingredients_en?: string | null
          ingredients_es?: string | null
          is_active?: boolean
          name_en?: string
          name_es?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "menu_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          author_user_id: string | null
          body: string
          booking_id: string | null
          channel: string
          created_at: string
          customer_id: string | null
          direction: string
          external_id: string | null
          id: string
          occurred_at: string
          request_id: string | null
          status: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          author_user_id?: string | null
          body: string
          booking_id?: string | null
          channel: string
          created_at?: string
          customer_id?: string | null
          direction: string
          external_id?: string | null
          id?: string
          occurred_at?: string
          request_id?: string | null
          status?: string
          subject?: string | null
        }
        Update: {
          author_user_id?: string | null
          body?: string
          booking_id?: string | null
          channel?: string
          created_at?: string
          customer_id?: string | null
          direction?: string
          external_id?: string | null
          id?: string
          occurred_at?: string
          request_id?: string | null
          status?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "staff_assignments"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "messages_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "customer_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          channel: string
          created_at: string
          customer_id: string | null
          error: string | null
          id: string
          payload: NonNullable<Json>
          read_at: string | null
          recipient_type: string
          scheduled_for: string
          sent_at: string | null
          status: string
          template: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          customer_id?: string | null
          error?: string | null
          id?: string
          payload?: NonNullable<Json>
          read_at?: string | null
          recipient_type: string
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          template: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          customer_id?: string | null
          error?: string | null
          id?: string
          payload?: NonNullable<Json>
          read_at?: string | null
          recipient_type?: string
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          template?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      package_inclusions: {
        Row: {
          body_en: string | null
          body_es: string | null
          created_at: string
          id: string
          label_en: string
          label_es: string
          package_id: string
          slug: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          body_en?: string | null
          body_es?: string | null
          created_at?: string
          id?: string
          label_en: string
          label_es: string
          package_id: string
          slug?: string | null
          sort_order?: number
        }
        Update: {
          body_en?: string | null
          body_es?: string | null
          created_at?: string
          id?: string
          label_en?: string
          label_es?: string
          package_id?: string
          slug?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "package_inclusions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
        ]
      }
      packages: {
        Row: {
          created_at: string
          id: string
          ideal_for_en: string | null
          ideal_for_es: string | null
          is_active: boolean
          is_featured: boolean
          name_en: string
          name_es: string
          slug: string
          sort_order: number
          starting_price_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ideal_for_en?: string | null
          ideal_for_es?: string | null
          is_active?: boolean
          is_featured?: boolean
          name_en: string
          name_es: string
          slug: string
          sort_order?: number
          starting_price_cents: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          ideal_for_en?: string | null
          ideal_for_es?: string | null
          is_active?: boolean
          is_featured?: boolean
          name_en?: string
          name_es?: string
          slug?: string
          sort_order?: number
          starting_price_cents?: number
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_cents: number
          booking_id: string | null
          created_at: string
          currency: string
          failure_reason: string | null
          hold_id: string | null
          id: string
          kind: string
          paid_at: string | null
          provider: string
          provider_payment_id: string | null
          quote_id: string | null
          recorded_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          booking_id?: string | null
          created_at?: string
          currency?: string
          failure_reason?: string | null
          hold_id?: string | null
          id?: string
          kind: string
          paid_at?: string | null
          provider: string
          provider_payment_id?: string | null
          quote_id?: string | null
          recorded_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          booking_id?: string | null
          created_at?: string
          currency?: string
          failure_reason?: string | null
          hold_id?: string | null
          id?: string
          kind?: string
          paid_at?: string | null
          provider?: string
          provider_payment_id?: string | null
          quote_id?: string | null
          recorded_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "staff_assignments"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "payments_hold_id_fkey"
            columns: ["hold_id"]
            isOneToOne: false
            referencedRelation: "reservation_holds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_rules: {
        Row: {
          add_on_id: string | null
          amount_cents: number | null
          conditions: NonNullable<Json>
          created_at: string
          id: string
          is_active: boolean
          max_guests: number | null
          min_guests: number | null
          name: string
          package_id: string | null
          percent_bps: number | null
          priority: number
          rule_type: string
          updated_at: string
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          add_on_id?: string | null
          amount_cents?: number | null
          conditions?: NonNullable<Json>
          created_at?: string
          id?: string
          is_active?: boolean
          max_guests?: number | null
          min_guests?: number | null
          name: string
          package_id?: string | null
          percent_bps?: number | null
          priority?: number
          rule_type: string
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          add_on_id?: string | null
          amount_cents?: number | null
          conditions?: NonNullable<Json>
          created_at?: string
          id?: string
          is_active?: boolean
          max_guests?: number | null
          min_guests?: number | null
          name?: string
          package_id?: string | null
          percent_bps?: number | null
          priority?: number
          rule_type?: string
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pricing_rules_add_on_id_fkey"
            columns: ["add_on_id"]
            isOneToOne: false
            referencedRelation: "add_ons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricing_rules_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_lines: {
        Row: {
          add_on_id: string | null
          created_at: string
          description: string
          id: string
          kind: string
          line_total_cents: number
          menu_item_id: string | null
          package_id: string | null
          quantity: number
          quote_id: string
          sort_order: number
          unit_price_cents: number
        }
        ComputedFields: never
        Insert: {
          add_on_id?: string | null
          created_at?: string
          description: string
          id?: string
          kind: string
          line_total_cents: number
          menu_item_id?: string | null
          package_id?: string | null
          quantity?: number
          quote_id: string
          sort_order?: number
          unit_price_cents: number
        }
        Update: {
          add_on_id?: string | null
          created_at?: string
          description?: string
          id?: string
          kind?: string
          line_total_cents?: number
          menu_item_id?: string | null
          package_id?: string | null
          quantity?: number
          quote_id?: string
          sort_order?: number
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_lines_add_on_id_fkey"
            columns: ["add_on_id"]
            isOneToOne: false
            referencedRelation: "add_ons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_lines_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_lines_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_lines_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          accepted_at: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          deposit_cents: number
          discount_cents: number
          event_date: string | null
          fee_cents: number
          guest_count: number | null
          id: string
          notes: string | null
          package_id: string | null
          quote_no: number
          request_id: string | null
          sent_at: string | null
          status: string
          subtotal_cents: number
          supersedes_id: string | null
          tax_cents: number
          total_cents: number
          updated_at: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          deposit_cents?: number
          discount_cents?: number
          event_date?: string | null
          fee_cents?: number
          guest_count?: number | null
          id?: string
          notes?: string | null
          package_id?: string | null
          quote_no?: never
          request_id?: string | null
          sent_at?: string | null
          status?: string
          subtotal_cents?: number
          supersedes_id?: string | null
          tax_cents?: number
          total_cents?: number
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          deposit_cents?: number
          discount_cents?: number
          event_date?: string | null
          fee_cents?: number
          guest_count?: number | null
          id?: string
          notes?: string | null
          package_id?: string | null
          quote_no?: never
          request_id?: string | null
          sent_at?: string | null
          status?: string
          subtotal_cents?: number
          supersedes_id?: string | null
          tax_cents?: number
          total_cents?: number
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "customer_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_supersedes_id_fkey"
            columns: ["supersedes_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      reservation_holds: {
        Row: {
          booking_id: string | null
          created_at: string
          customer_id: string | null
          event_date: string
          expires_at: string
          id: string
          period: unknown
          request_id: string | null
          status: string
          truck_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          customer_id?: string | null
          event_date: string
          expires_at: string
          id?: string
          period: unknown
          request_id?: string | null
          status?: string
          truck_id?: string | null
          updated_at?: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          customer_id?: string | null
          event_date?: string
          expires_at?: string
          id?: string
          period?: unknown
          request_id?: string | null
          status?: string
          truck_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservation_holds_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservation_holds_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "staff_assignments"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "reservation_holds_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservation_holds_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "customer_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservation_holds_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "trucks"
            referencedColumns: ["id"]
          },
        ]
      }
      resource_allocations: {
        Row: {
          booking_id: string
          created_at: string
          id: string
          notes: string | null
          period: unknown
          resource_type: string
          staff_id: string | null
          status: string
          truck_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          id?: string
          notes?: string | null
          period: unknown
          resource_type: string
          staff_id?: string | null
          status?: string
          truck_id?: string | null
          updated_at?: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          period?: unknown
          resource_type?: string
          staff_id?: string | null
          status?: string
          truck_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "resource_allocations_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resource_allocations_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "staff_assignments"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "resource_allocations_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resource_allocations_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "trucks"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          code: string
          created_at: string
          description: string | null
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          name: string
          sort_order?: number
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      schema_migrations: {
        Row: {
          applied_at: string
          checksum: string
          name: string
          version: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          checksum: string
          name: string
          version: string
        }
        Update: {
          applied_at?: string
          checksum?: string
          name?: string
          version?: string
        }
        Relationships: []
      }
      sessions: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          idle_expires_at: string
          ip: unknown
          last_seen_at: string
          revoked_at: string | null
          revoked_reason: string | null
          token_hash: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          idle_expires_at: string
          ip?: unknown
          last_seen_at?: string
          revoked_at?: string | null
          revoked_reason?: string | null
          token_hash: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          idle_expires_at?: string
          ip?: unknown
          last_seen_at?: string
          revoked_at?: string | null
          revoked_reason?: string | null
          token_hash?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_members: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          job_title: string | null
          phone: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id?: string
          is_active?: boolean
          job_title?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_active?: boolean
          job_title?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      trucks: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_credentials: {
        Row: {
          failed_attempts: number
          locked_until: string | null
          password_changed_at: string
          password_hash: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          failed_attempts?: number
          locked_until?: string | null
          password_changed_at?: string
          password_hash: string
          updated_at?: string
          user_id: string
        }
        Update: {
          failed_attempts?: number
          locked_until?: string | null
          password_changed_at?: string
          password_hash?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_credentials_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          auth_user_id: string | null
          created_at: string
          customer_id: string | null
          email: string
          full_name: string
          id: string
          is_active: boolean
          last_login_at: string | null
          must_change_password: boolean
          phone: string | null
          role_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          customer_id?: string | null
          email: string
          full_name: string
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          must_change_password?: boolean
          phone?: string | null
          role_code: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          customer_id?: string | null
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          must_change_password?: boolean
          phone?: string | null
          role_code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_role_code_fkey"
            columns: ["role_code"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["code"]
          },
        ]
      }
    }
    Views: {
      staff_assignments: {
        Row: {
          allocation_id: string | null
          allocation_status: string | null
          booking_id: string | null
          booking_no: number | null
          booking_status: string | null
          customer_name: string | null
          customer_phone: string | null
          event_date: string | null
          event_ends_at: string | null
          event_starts_at: string | null
          event_type: string | null
          guest_count: number | null
          package_name_en: string | null
          package_name_es: string | null
          shift: unknown
          truck_name: string | null
          venue_address: string | null
          venue_city: string | null
          venue_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      business_date: { Args: { ts: string }; Returns: string }
      claim_customer_id: { Args: Record<PropertyKey, never>; Returns: string }
      claim_role: { Args: Record<PropertyKey, never>; Returns: string }
      claim_staff_id: { Args: Record<PropertyKey, never>; Returns: string }
      claim_user_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_environment: { Args: Record<PropertyKey, never>; Returns: string }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_team: { Args: Record<PropertyKey, never>; Returns: boolean }
      owns_booking: { Args: { p_booking: string }; Returns: boolean }
      owns_quote: { Args: { p_quote: string }; Returns: boolean }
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
  app: {
    Enums: {},
  },
} as const
