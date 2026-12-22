/**
 * GENERATED from supabase/migrations by server/db/gen-types.ts (npm run db:types) - do not edit by hand.
 * The database drivers return int8 as number, timestamptz as ISO strings
 * and date as YYYY-MM-DD strings, matching these types (see server/db/client.ts).
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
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
      }
      auth_events: {
        Row: {
          event: string
          id: number
          ip: unknown | null
          occurred_at: string
          request_id: string | null
          user_id: string | null
        }
        Insert: {
          event: string
          id?: never
          ip?: unknown | null
          occurred_at?: string
          request_id?: string | null
          user_id?: string | null
        }
        Update: {
          event?: string
          id?: never
          ip?: unknown | null
          occurred_at?: string
          request_id?: string | null
          user_id?: string | null
        }
      }
      automation_events: {
        Row: {
          aggregate_id: string | null
          aggregate_type: string
          attempts: number
          available_at: string
          created_at: string
          event_type: string
          handled_by: string | null
          id: string
          idempotency_key: string
          last_error: string | null
          lease_until: string | null
          payload: Json
          processed_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          aggregate_id?: string | null
          aggregate_type: string
          attempts?: number
          available_at?: string
          created_at?: string
          event_type: string
          handled_by?: string | null
          id?: string
          idempotency_key: string
          last_error?: string | null
          lease_until?: string | null
          payload?: Json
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
          handled_by?: string | null
          id?: string
          idempotency_key?: string
          last_error?: string | null
          lease_until?: string | null
          payload?: Json
          processed_at?: string | null
          status?: string
          updated_at?: string
        }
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
      }
      booking_policy: {
        Row: {
          balance_due_days: number | null
          cancellation_policy_en: string | null
          cancellation_policy_es: string | null
          default_event_minutes: number | null
          deposit_refund_days: number | null
          followup_days: number | null
          id: boolean
          instant_booking: boolean
          max_advance_days: number | null
          max_guests: number | null
          min_guests: number | null
          min_notice_days: number | null
          one_event_per_truck_day: boolean
          quote_valid_days: number | null
          reminder_days: number[]
          requests_enabled: boolean
          require_agreement: boolean
          setup_minutes: number | null
          teardown_minutes: number | null
          updated_at: string
        }
        Insert: {
          balance_due_days?: number | null
          cancellation_policy_en?: string | null
          cancellation_policy_es?: string | null
          default_event_minutes?: number | null
          deposit_refund_days?: number | null
          followup_days?: number | null
          id?: boolean
          instant_booking?: boolean
          max_advance_days?: number | null
          max_guests?: number | null
          min_guests?: number | null
          min_notice_days?: number | null
          one_event_per_truck_day?: boolean
          quote_valid_days?: number | null
          reminder_days?: number[]
          requests_enabled?: boolean
          require_agreement?: boolean
          setup_minutes?: number | null
          teardown_minutes?: number | null
          updated_at?: string
        }
        Update: {
          balance_due_days?: number | null
          cancellation_policy_en?: string | null
          cancellation_policy_es?: string | null
          default_event_minutes?: number | null
          deposit_refund_days?: number | null
          followup_days?: number | null
          id?: boolean
          instant_booking?: boolean
          max_advance_days?: number | null
          max_guests?: number | null
          min_guests?: number | null
          min_notice_days?: number | null
          one_event_per_truck_day?: boolean
          quote_valid_days?: number | null
          reminder_days?: number[]
          requests_enabled?: boolean
          require_agreement?: boolean
          setup_minutes?: number | null
          teardown_minutes?: number | null
          updated_at?: string
        }
      }
      bookings: {
        Row: {
          attention: string | null
          balance_due_on: string | null
          booked_instantly: boolean
          booking_no: number
          cancel_reason: string | null
          cancelled_at: string | null
          completed_at: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          crew_notes: string | null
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
        Insert: {
          attention?: string | null
          balance_due_on?: string | null
          booked_instantly?: boolean
          booking_no?: never
          cancel_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          crew_notes?: string | null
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
          attention?: string | null
          balance_due_on?: string | null
          booked_instantly?: boolean
          booking_no?: never
          cancel_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          crew_notes?: string | null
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
      }
      calendar_syncs: {
        Row: {
          booking_id: string
          error: string | null
          external_id: string | null
          id: string
          status: string
          synced_at: string
        }
        Insert: {
          booking_id: string
          error?: string | null
          external_id?: string | null
          id?: string
          status: string
          synced_at?: string
        }
        Update: {
          booking_id?: string
          error?: string | null
          external_id?: string | null
          id?: string
          status?: string
          synced_at?: string
        }
      }
      commission_entries: {
        Row: {
          amount_cents: number
          booking_id: string
          created_at: string
          entry_no: number
          id: string
          kind: string
          payment_id: string | null
          provider_ref: string | null
          reason: string
          status: string
        }
        Insert: {
          amount_cents: number
          booking_id: string
          created_at?: string
          entry_no?: never
          id?: string
          kind: string
          payment_id?: string | null
          provider_ref?: string | null
          reason: string
          status: string
        }
        Update: {
          amount_cents?: number
          booking_id?: string
          created_at?: string
          entry_no?: never
          id?: string
          kind?: string
          payment_id?: string | null
          provider_ref?: string | null
          reason?: string
          status?: string
        }
      }
      commission_payout_items: {
        Row: {
          active: boolean
          amount_cents: number
          entry_id: string
          payout_id: string
        }
        Insert: {
          active?: boolean
          amount_cents: number
          entry_id: string
          payout_id: string
        }
        Update: {
          active?: boolean
          amount_cents?: number
          entry_id?: string
          payout_id?: string
        }
      }
      commission_payouts: {
        Row: {
          amount_cents: number
          id: string
          method: string
          note: string | null
          paid_on: string
          payout_no: number
          recorded_at: string
          recorded_by: string
          reference: string
          status: string
          status_changed_at: string | null
          status_changed_by: string | null
          status_reason: string | null
          updated_at: string
          verification: string
        }
        Insert: {
          amount_cents: number
          id?: string
          method: string
          note?: string | null
          paid_on: string
          payout_no?: never
          recorded_at?: string
          recorded_by: string
          reference: string
          status?: string
          status_changed_at?: string | null
          status_changed_by?: string | null
          status_reason?: string | null
          updated_at?: string
          verification: string
        }
        Update: {
          amount_cents?: number
          id?: string
          method?: string
          note?: string | null
          paid_on?: string
          payout_no?: never
          recorded_at?: string
          recorded_by?: string
          reference?: string
          status?: string
          status_changed_at?: string | null
          status_changed_by?: string | null
          status_reason?: string | null
          updated_at?: string
          verification?: string
        }
      }
      commission_terms: {
        Row: {
          agency_name: string
          agreed_at: string | null
          agreed_by: string | null
          amount_cents: number
          id: boolean
          is_active: boolean
          updated_at: string
        }
        Insert: {
          agency_name?: string
          agreed_at?: string | null
          agreed_by?: string | null
          amount_cents?: number
          id?: boolean
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          agency_name?: string
          agreed_at?: string | null
          agreed_by?: string | null
          amount_cents?: number
          id?: boolean
          is_active?: boolean
          updated_at?: string
        }
      }
      contract_templates: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          body_en: string
          body_es: string
          created_at: string
          id: string
          name: string
          status: string
          title_en: string
          title_es: string
          updated_at: string
          version: number
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          body_en: string
          body_es: string
          created_at?: string
          id?: string
          name: string
          status?: string
          title_en: string
          title_es: string
          updated_at?: string
          version?: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          body_en?: string
          body_es?: string
          created_at?: string
          id?: string
          name?: string
          status?: string
          title_en?: string
          title_es?: string
          updated_at?: string
          version?: number
        }
      }
      contracts: {
        Row: {
          body: string | null
          booking_id: string
          created_at: string
          document_path: string | null
          document_sha256: string | null
          id: string
          language: string
          sent_at: string | null
          signed_at: string | null
          signer_ip: unknown | null
          signer_name: string | null
          signer_user_agent: string | null
          status: string
          template_id: string | null
          title: string | null
          updated_at: string
          version: number
        }
        Insert: {
          body?: string | null
          booking_id: string
          created_at?: string
          document_path?: string | null
          document_sha256?: string | null
          id?: string
          language?: string
          sent_at?: string | null
          signed_at?: string | null
          signer_ip?: unknown | null
          signer_name?: string | null
          signer_user_agent?: string | null
          status?: string
          template_id?: string | null
          title?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          body?: string | null
          booking_id?: string
          created_at?: string
          document_path?: string | null
          document_sha256?: string | null
          id?: string
          language?: string
          sent_at?: string | null
          signed_at?: string | null
          signer_ip?: unknown | null
          signer_name?: string | null
          signer_user_agent?: string | null
          status?: string
          template_id?: string | null
          title?: string | null
          updated_at?: string
          version?: number
        }
      }
      customer_requests: {
        Row: {
          attribution: Json
          close_reason: string | null
          created_at: string
          customer_id: string
          dietary_notes: string | null
          duration_minutes: number | null
          estimate: Json | null
          event_date: string | null
          event_type: string | null
          guest_count: number | null
          id: string
          language: string
          manager_notes: string | null
          message: string | null
          package_id: string | null
          promo_code: string | null
          request_no: number
          selections: Json
          source: string
          start_time: string | null
          status: string
          submission_key: string | null
          updated_at: string
          venue_address: string | null
          venue_city: string | null
          venue_name: string | null
        }
        Insert: {
          attribution?: Json
          close_reason?: string | null
          created_at?: string
          customer_id: string
          dietary_notes?: string | null
          duration_minutes?: number | null
          estimate?: Json | null
          event_date?: string | null
          event_type?: string | null
          guest_count?: number | null
          id?: string
          language?: string
          manager_notes?: string | null
          message?: string | null
          package_id?: string | null
          promo_code?: string | null
          request_no?: never
          selections?: Json
          source: string
          start_time?: string | null
          status?: string
          submission_key?: string | null
          updated_at?: string
          venue_address?: string | null
          venue_city?: string | null
          venue_name?: string | null
        }
        Update: {
          attribution?: Json
          close_reason?: string | null
          created_at?: string
          customer_id?: string
          dietary_notes?: string | null
          duration_minutes?: number | null
          estimate?: Json | null
          event_date?: string | null
          event_type?: string | null
          guest_count?: number | null
          id?: string
          language?: string
          manager_notes?: string | null
          message?: string | null
          package_id?: string | null
          promo_code?: string | null
          request_no?: never
          selections?: Json
          source?: string
          start_time?: string | null
          status?: string
          submission_key?: string | null
          updated_at?: string
          venue_address?: string | null
          venue_city?: string | null
          venue_name?: string | null
        }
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
      }
      environment: {
        Row: {
          created_at: string
          id: boolean
          name: string
        }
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
      }
      integration_checks: {
        Row: {
          checked_at: string
          detail: string | null
          id: number
          ok: boolean
          provider: string
        }
        Insert: {
          checked_at?: string
          detail?: string | null
          id?: never
          ok: boolean
          provider: string
        }
        Update: {
          checked_at?: string
          detail?: string | null
          id?: never
          ok?: boolean
          provider?: string
        }
      }
      integration_settings: {
        Row: {
          config: Json
          created_at: string
          display_name: string
          mode: string
          notes: string | null
          provider: string
          secret_env_var: string | null
          updated_at: string
        }
        Insert: {
          config?: Json
          created_at?: string
          display_name: string
          mode?: string
          notes?: string | null
          provider: string
          secret_env_var?: string | null
          updated_at?: string
        }
        Update: {
          config?: Json
          created_at?: string
          display_name?: string
          mode?: string
          notes?: string | null
          provider?: string
          secret_env_var?: string | null
          updated_at?: string
        }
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
      }
      message_templates: {
        Row: {
          body_en: string
          body_es: string
          created_at: string
          id: string
          is_enabled: boolean
          key: string
          subject_en: string
          subject_es: string
          updated_at: string
        }
        Insert: {
          body_en: string
          body_es: string
          created_at?: string
          id?: string
          is_enabled?: boolean
          key: string
          subject_en: string
          subject_es: string
          updated_at?: string
        }
        Update: {
          body_en?: string
          body_es?: string
          created_at?: string
          id?: string
          is_enabled?: boolean
          key?: string
          subject_en?: string
          subject_es?: string
          updated_at?: string
        }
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
          read_at: string | null
          request_id: string | null
          status: string
          subject: string | null
        }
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
          read_at?: string | null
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
          read_at?: string | null
          request_id?: string | null
          status?: string
          subject?: string | null
        }
      }
      notification_preferences: {
        Row: {
          channel: string
          customer_id: string | null
          enabled: boolean
          id: string
          topic: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          channel: string
          customer_id?: string | null
          enabled: boolean
          id?: string
          topic: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          channel?: string
          customer_id?: string | null
          enabled?: boolean
          id?: string
          topic?: string
          updated_at?: string
          user_id?: string | null
        }
      }
      notifications: {
        Row: {
          attempts: number
          body: string | null
          booking_id: string | null
          channel: string
          created_at: string
          customer_id: string | null
          dedupe_key: string | null
          error: string | null
          id: string
          language: string
          link: string | null
          payload: Json
          provider: string | null
          provider_message_id: string | null
          read_at: string | null
          recipient_type: string
          request_id: string | null
          scheduled_for: string
          sent_at: string | null
          status: string
          subject: string | null
          template: string
          to_address: string | null
          topic: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          attempts?: number
          body?: string | null
          booking_id?: string | null
          channel: string
          created_at?: string
          customer_id?: string | null
          dedupe_key?: string | null
          error?: string | null
          id?: string
          language?: string
          link?: string | null
          payload?: Json
          provider?: string | null
          provider_message_id?: string | null
          read_at?: string | null
          recipient_type: string
          request_id?: string | null
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          subject?: string | null
          template: string
          to_address?: string | null
          topic?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attempts?: number
          body?: string | null
          booking_id?: string | null
          channel?: string
          created_at?: string
          customer_id?: string | null
          dedupe_key?: string | null
          error?: string | null
          id?: string
          language?: string
          link?: string | null
          payload?: Json
          provider?: string | null
          provider_message_id?: string | null
          read_at?: string | null
          recipient_type?: string
          request_id?: string | null
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          subject?: string | null
          template?: string
          to_address?: string | null
          topic?: string
          updated_at?: string
          user_id?: string | null
        }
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
      }
      payment_events: {
        Row: {
          detail: string | null
          event_type: string
          id: string
          outcome: string
          payment_id: string | null
          provider: string
          provider_event_id: string
          received_at: string
        }
        Insert: {
          detail?: string | null
          event_type: string
          id?: string
          outcome: string
          payment_id?: string | null
          provider: string
          provider_event_id: string
          received_at?: string
        }
        Update: {
          detail?: string | null
          event_type?: string
          id?: string
          outcome?: string
          payment_id?: string | null
          provider?: string
          provider_event_id?: string
          received_at?: string
        }
      }
      payments: {
        Row: {
          amount_cents: number
          booking_id: string | null
          checkout_expires_at: string | null
          checkout_url: string | null
          commission_cents: number
          created_at: string
          currency: string
          failure_reason: string | null
          hold_id: string | null
          id: string
          idempotency_key: string | null
          kind: string
          method: string | null
          note: string | null
          paid_at: string | null
          provider: string
          provider_payment_id: string | null
          quote_id: string | null
          recorded_by: string | null
          refund_of: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount_cents: number
          booking_id?: string | null
          checkout_expires_at?: string | null
          checkout_url?: string | null
          commission_cents?: number
          created_at?: string
          currency?: string
          failure_reason?: string | null
          hold_id?: string | null
          id?: string
          idempotency_key?: string | null
          kind: string
          method?: string | null
          note?: string | null
          paid_at?: string | null
          provider: string
          provider_payment_id?: string | null
          quote_id?: string | null
          recorded_by?: string | null
          refund_of?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          booking_id?: string | null
          checkout_expires_at?: string | null
          checkout_url?: string | null
          commission_cents?: number
          created_at?: string
          currency?: string
          failure_reason?: string | null
          hold_id?: string | null
          id?: string
          idempotency_key?: string | null
          kind?: string
          method?: string | null
          note?: string | null
          paid_at?: string | null
          provider?: string
          provider_payment_id?: string | null
          quote_id?: string | null
          recorded_by?: string | null
          refund_of?: string | null
          status?: string
          updated_at?: string
        }
      }
      portal_links: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string
          expires_at: string
          id: string
          last_used_at: string | null
          revoked_at: string | null
          token_hash: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id: string
          expires_at: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string
          expires_at?: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash?: string
        }
      }
      pricing_rules: {
        Row: {
          add_on_id: string | null
          amount_cents: number | null
          conditions: Json
          created_at: string
          id: string
          is_active: boolean
          label_en: string | null
          label_es: string | null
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
        Insert: {
          add_on_id?: string | null
          amount_cents?: number | null
          conditions?: Json
          created_at?: string
          id?: string
          is_active?: boolean
          label_en?: string | null
          label_es?: string | null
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
          conditions?: Json
          created_at?: string
          id?: string
          is_active?: boolean
          label_en?: string | null
          label_es?: string | null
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
      }
      promotions: {
        Row: {
          amount_cents: number | null
          code: string
          created_at: string
          ends_on: string | null
          id: string
          is_active: boolean
          max_redemptions: number | null
          min_subtotal_cents: number | null
          name_en: string
          name_es: string
          package_id: string | null
          percent_bps: number | null
          starts_on: string | null
          updated_at: string
        }
        Insert: {
          amount_cents?: number | null
          code: string
          created_at?: string
          ends_on?: string | null
          id?: string
          is_active?: boolean
          max_redemptions?: number | null
          min_subtotal_cents?: number | null
          name_en: string
          name_es: string
          package_id?: string | null
          percent_bps?: number | null
          starts_on?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number | null
          code?: string
          created_at?: string
          ends_on?: string | null
          id?: string
          is_active?: boolean
          max_redemptions?: number | null
          min_subtotal_cents?: number | null
          name_en?: string
          name_es?: string
          package_id?: string | null
          percent_bps?: number | null
          starts_on?: string | null
          updated_at?: string
        }
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          device: string | null
          endpoint: string
          failures: number
          id: string
          last_sent_at: string | null
          p256dh: string
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          device?: string | null
          endpoint: string
          failures?: number
          id?: string
          last_sent_at?: string | null
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          device?: string | null
          endpoint?: string
          failures?: number
          id?: string
          last_sent_at?: string | null
          p256dh?: string
          user_id?: string
        }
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
      }
      quotes: {
        Row: {
          accepted_at: string | null
          balance_due_on: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          decline_reason: string | null
          declined_at: string | null
          deposit_cents: number
          discount_cents: number
          event_date: string | null
          event_ends_at: string | null
          event_starts_at: string | null
          event_type: string | null
          fee_cents: number
          guest_count: number | null
          id: string
          language: string
          message_to_customer: string | null
          notes: string | null
          package_id: string | null
          promotion_id: string | null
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
          venue_address: string | null
          venue_city: string | null
          venue_name: string | null
        }
        Insert: {
          accepted_at?: string | null
          balance_due_on?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          decline_reason?: string | null
          declined_at?: string | null
          deposit_cents?: number
          discount_cents?: number
          event_date?: string | null
          event_ends_at?: string | null
          event_starts_at?: string | null
          event_type?: string | null
          fee_cents?: number
          guest_count?: number | null
          id?: string
          language?: string
          message_to_customer?: string | null
          notes?: string | null
          package_id?: string | null
          promotion_id?: string | null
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
          venue_address?: string | null
          venue_city?: string | null
          venue_name?: string | null
        }
        Update: {
          accepted_at?: string | null
          balance_due_on?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          decline_reason?: string | null
          declined_at?: string | null
          deposit_cents?: number
          discount_cents?: number
          event_date?: string | null
          event_ends_at?: string | null
          event_starts_at?: string | null
          event_type?: string | null
          fee_cents?: number
          guest_count?: number | null
          id?: string
          language?: string
          message_to_customer?: string | null
          notes?: string | null
          package_id?: string | null
          promotion_id?: string | null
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
          venue_address?: string | null
          venue_city?: string | null
          venue_name?: string | null
        }
      }
      rate_counters: {
        Row: {
          bucket: string
          hits: number
          window_start: string
        }
        Insert: {
          bucket: string
          hits?: number
          window_start: string
        }
        Update: {
          bucket?: string
          hits?: number
          window_start?: string
        }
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
      }
      roles: {
        Row: {
          code: string
          created_at: string
          description: string | null
          name: string
          sort_order: number
        }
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
      }
      schema_migrations: {
        Row: {
          applied_at: string
          checksum: string
          name: string
          version: string
        }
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
      }
      sessions: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          idle_expires_at: string
          ip: unknown | null
          last_seen_at: string
          revoked_at: string | null
          revoked_reason: string | null
          token_hash: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          idle_expires_at: string
          ip?: unknown | null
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
          ip?: unknown | null
          last_seen_at?: string
          revoked_at?: string | null
          revoked_reason?: string | null
          token_hash?: string
          user_agent?: string | null
          user_id?: string
        }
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
      }
    }
    Views: {
      commission_payout_statement: {
        Row: {
          amount_cents: number | null
          entry_nos: number[] | null
          method: string | null
          note: string | null
          paid_on: string | null
          payout_no: number | null
          recorded_at: string | null
          recorded_by_name: string | null
          reference: string | null
          status: string | null
          status_changed_at: string | null
          status_changed_by_name: string | null
          status_reason: string | null
          verification: string | null
        }
      }
      commission_settlement: {
        Row: {
          amount_cents: number | null
          booking_no: number | null
          created_at: string | null
          entry_no: number | null
          event_date: string | null
          id: string | null
          ledger_status: string | null
          paid_on: string | null
          payout_no: number | null
          reversed: boolean | null
          settlement: string | null
        }
      }
      commission_statement: {
        Row: {
          amount_cents: number | null
          booking_no: number | null
          booking_status: string | null
          created_at: string | null
          entry_no: number | null
          event_date: string | null
          id: string | null
          kind: string | null
          reason: string | null
          status: string | null
        }
      }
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
          shift: unknown | null
          truck_name: string | null
          venue_address: string | null
          venue_city: string | null
          venue_name: string | null
        }
      }
    }
  }
}
