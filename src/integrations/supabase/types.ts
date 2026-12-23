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
      affiliate_commissions: {
        Row: {
          amount: number
          commission_date: string
          created_at: string
          created_by: string | null
          description: string
          file_paths: string[]
          id: string
          lead_id: string | null
          notes: string | null
          partner_id: string
          rate_per_ton: number | null
          settlement_id: string | null
          status: string
          tons: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          commission_date?: string
          created_at?: string
          created_by?: string | null
          description: string
          file_paths?: string[]
          id?: string
          lead_id?: string | null
          notes?: string | null
          partner_id: string
          rate_per_ton?: number | null
          settlement_id?: string | null
          status?: string
          tons?: number | null
          updated_at?: string
        }
        Update: {
          amount?: number
          commission_date?: string
          created_at?: string
          created_by?: string | null
          description?: string
          file_paths?: string[]
          id?: string
          lead_id?: string | null
          notes?: string | null
          partner_id?: string
          rate_per_ton?: number | null
          settlement_id?: string | null
          status?: string
          tons?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_commissions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "affiliate_commissions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "affiliate_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "affiliate_commissions_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "affiliate_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      affiliate_partners: {
        Row: {
          bank_account: string | null
          created_at: string
          created_by: string | null
          email: string | null
          full_name: string
          id: string
          nip: string | null
          notes: string | null
          phone: string | null
          rate_per_ton: number | null
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          bank_account?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name: string
          id?: string
          nip?: string | null
          notes?: string | null
          phone?: string | null
          rate_per_ton?: number | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          bank_account?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name?: string
          id?: string
          nip?: string | null
          notes?: string | null
          phone?: string | null
          rate_per_ton?: number | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      affiliate_settlements: {
        Row: {
          created_at: string
          created_by: string | null
          expense_id: string | null
          id: string
          method: string
          notes: string | null
          paid_at: string
          partner_id: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expense_id?: string | null
          id?: string
          method?: string
          notes?: string | null
          paid_at?: string
          partner_id: string
          total_amount?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expense_id?: string | null
          id?: string
          method?: string
          notes?: string | null
          paid_at?: string
          partner_id?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_settlements_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "affiliate_settlements_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "affiliate_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: string
        }
        Relationships: []
      }
      backups: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          kind: string
          size_bytes: number | null
          tables_count: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          id?: string
          kind?: string
          size_bytes?: number | null
          tables_count?: number | null
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          kind?: string
          size_bytes?: number | null
          tables_count?: number | null
        }
        Relationships: []
      }
      correction_entries: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          creditor_id: string
          debtor_id: string
          description: string
          entry_date: string
          id: string
          settled_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          creditor_id: string
          debtor_id: string
          description: string
          entry_date?: string
          id?: string
          settled_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          creditor_id?: string
          debtor_id?: string
          description?: string
          entry_date?: string
          id?: string
          settled_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "correction_entries_creditor_id_fkey"
            columns: ["creditor_id"]
            isOneToOne: false
            referencedRelation: "correction_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "correction_entries_debtor_id_fkey"
            columns: ["debtor_id"]
            isOneToOne: false
            referencedRelation: "correction_people"
            referencedColumns: ["id"]
          },
        ]
      }
      correction_people: {
        Row: {
          created_at: string
          created_by: string | null
          full_name: string
          id: string
          is_active: boolean
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          full_name: string
          id?: string
          is_active?: boolean
          notes?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      employee_work_logs: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          employee_id: string
          entry_type: string
          expense_id: string | null
          id: string
          notes: string | null
          pallets_count: number
          rate: number
          status: string
          updated_at: string
          work_date: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          created_by?: string | null
          employee_id: string
          entry_type?: string
          expense_id?: string | null
          id?: string
          notes?: string | null
          pallets_count?: number
          rate?: number
          status?: string
          updated_at?: string
          work_date: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string
          entry_type?: string
          expense_id?: string | null
          id?: string
          notes?: string | null
          pallets_count?: number
          rate?: number
          status?: string
          updated_at?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_work_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_work_logs_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          created_at: string
          created_by: string | null
          daily_rate: number
          driver_id: string | null
          employee_type: string
          full_name: string
          id: string
          notes: string | null
          pallet_rate: number
          phone: string | null
          position: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          daily_rate?: number
          driver_id?: string | null
          employee_type?: string
          full_name: string
          id?: string
          notes?: string | null
          pallet_rate?: number
          phone?: string | null
          position?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          daily_rate?: number
          driver_id?: string | null
          employee_type?: string
          full_name?: string
          id?: string
          notes?: string | null
          pallet_rate?: number
          phone?: string | null
          position?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "fleet_drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          deleted_reason: string | null
          description: string
          employee_id: string | null
          expense_date: string
          fixed_asset_id: string | null
          id: string
          notes: string | null
          period_end: string | null
          period_start: string | null
          updated_at: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          category?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          description: string
          employee_id?: string | null
          expense_date?: string
          fixed_asset_id?: string | null
          id?: string
          notes?: string | null
          period_end?: string | null
          period_start?: string | null
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          description?: string
          employee_id?: string | null
          expense_date?: string
          fixed_asset_id?: string | null
          id?: string
          notes?: string | null
          period_end?: string | null
          period_start?: string | null
          updated_at?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "expenses_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_fixed_asset_id_fkey"
            columns: ["fixed_asset_id"]
            isOneToOne: false
            referencedRelation: "fixed_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      external_carriers: {
        Row: {
          base_rate_per_km: number | null
          company_name: string
          contact_person: string | null
          created_at: string
          email: string | null
          id: string
          nip: string | null
          notes: string | null
          phone: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_rate_per_km?: number | null
          company_name: string
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nip?: string | null
          notes?: string | null
          phone?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          base_rate_per_km?: number | null
          company_name?: string
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nip?: string | null
          notes?: string | null
          phone?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      fixed_assets: {
        Row: {
          archived_at: string | null
          category: string
          created_at: string
          created_by: string | null
          id: string
          identifier: string | null
          name: string
          next_service_date: string | null
          notes: string | null
          purchase_date: string | null
          purchase_value: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          identifier?: string | null
          name: string
          next_service_date?: string | null
          notes?: string | null
          purchase_date?: string | null
          purchase_value?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          identifier?: string | null
          name?: string
          next_service_date?: string | null
          notes?: string | null
          purchase_date?: string | null
          purchase_value?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      fleet_drivers: {
        Row: {
          created_at: string
          email: string | null
          first_name: string
          id: string
          last_name: string
          notes: string | null
          phone: string | null
          status: string
          trailer_id: string | null
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          first_name: string
          id?: string
          last_name: string
          notes?: string | null
          phone?: string | null
          status?: string
          trailer_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          last_name?: string
          notes?: string | null
          phone?: string | null
          status?: string
          trailer_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fleet_drivers_trailer_id_fkey"
            columns: ["trailer_id"]
            isOneToOne: false
            referencedRelation: "fleet_trailers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fleet_drivers_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "fleet_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      fleet_trailers: {
        Row: {
          capacity_tons: number | null
          created_at: string
          id: string
          notes: string | null
          registration: string
          status: string
          trailer_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity_tons?: number | null
          created_at?: string
          id?: string
          notes?: string | null
          registration: string
          status?: string
          trailer_type?: string | null
          updated_at?: string
        }
        Update: {
          capacity_tons?: number | null
          created_at?: string
          id?: string
          notes?: string | null
          registration?: string
          status?: string
          trailer_type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      fleet_vehicles: {
        Row: {
          brand: string | null
          capacity_tons: number | null
          created_at: string
          id: string
          model: string | null
          notes: string | null
          registration: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          capacity_tons?: number | null
          created_at?: string
          id?: string
          model?: string | null
          notes?: string | null
          registration: string
          status?: string
          updated_at?: string
        }
        Update: {
          brand?: string | null
          capacity_tons?: number | null
          created_at?: string
          id?: string
          model?: string | null
          notes?: string | null
          registration?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      fuel_prices: {
        Row: {
          created_at: string
          created_by: string | null
          fetched_at: string
          fuel_type: string
          id: string
          note: string | null
          price_per_liter: number
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          fetched_at?: string
          fuel_type?: string
          id?: string
          note?: string | null
          price_per_liter: number
          source?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          fetched_at?: string
          fuel_type?: string
          id?: string
          note?: string | null
          price_per_liter?: number
          source?: string
        }
        Relationships: []
      }
      import_drive_uploads: {
        Row: {
          created_at: string
          drive_file_id: string
          file_name: string | null
          id: string
          month: string
          source_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          drive_file_id: string
          file_name?: string | null
          id?: string
          month: string
          source_key: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          drive_file_id?: string
          file_name?: string | null
          id?: string
          month?: string
          source_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      import_hauls: {
        Row: {
          created_at: string
          created_by: string | null
          driver: string | null
          haul_date: string
          id: string
          notes: string | null
          post_to_stock: boolean
          stock_event_id: string | null
          tons: number
          units: number
          updated_at: string
          vehicle: string | null
          wagon_id: string
          weight_report_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          driver?: string | null
          haul_date?: string
          id?: string
          notes?: string | null
          post_to_stock?: boolean
          stock_event_id?: string | null
          tons: number
          units?: number
          updated_at?: string
          vehicle?: string | null
          wagon_id: string
          weight_report_path?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          driver?: string | null
          haul_date?: string
          id?: string
          notes?: string | null
          post_to_stock?: boolean
          stock_event_id?: string | null
          tons?: number
          units?: number
          updated_at?: string
          vehicle?: string | null
          wagon_id?: string
          weight_report_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "import_hauls_stock_event_id_fkey"
            columns: ["stock_event_id"]
            isOneToOne: false
            referencedRelation: "stock_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_hauls_wagon_id_fkey"
            columns: ["wagon_id"]
            isOneToOne: false
            referencedRelation: "import_wagons"
            referencedColumns: ["id"]
          },
        ]
      }
      import_payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          currency: string
          exchange_rate: number | null
          file_path: string | null
          file_path_2: string | null
          id: string
          notes: string | null
          paid_at: string
          reference: string | null
          supplier_id: string
          tons: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          currency?: string
          exchange_rate?: number | null
          file_path?: string | null
          file_path_2?: string | null
          id?: string
          notes?: string | null
          paid_at?: string
          reference?: string | null
          supplier_id: string
          tons: number
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          exchange_rate?: number | null
          file_path?: string | null
          file_path_2?: string | null
          id?: string
          notes?: string | null
          paid_at?: string
          reference?: string | null
          supplier_id?: string
          tons?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "import_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      import_suppliers: {
        Row: {
          country: string | null
          created_at: string
          created_by: string | null
          default_currency: string
          id: string
          name: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          created_at?: string
          created_by?: string | null
          default_currency?: string
          id?: string
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          country?: string | null
          created_at?: string
          created_by?: string | null
          default_currency?: string
          id?: string
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      import_wagon_costs: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          exchange_rate: number | null
          file_path: string | null
          id: string
          kind: string
          updated_at: string
          wagon_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          exchange_rate?: number | null
          file_path?: string | null
          id?: string
          kind?: string
          updated_at?: string
          wagon_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          exchange_rate?: number | null
          file_path?: string | null
          id?: string
          kind?: string
          updated_at?: string
          wagon_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_wagon_costs_wagon_id_fkey"
            columns: ["wagon_id"]
            isOneToOne: false
            referencedRelation: "import_wagons"
            referencedColumns: ["id"]
          },
        ]
      }
      import_wagons: {
        Row: {
          arrival_date: string
          closed_at: string | null
          created_at: string
          created_by: string | null
          declared_tons: number | null
          fuel_cost_per_haul: number | null
          id: string
          notes: string | null
          pickup_location_id: string | null
          real_cost_per_ton: number | null
          status: string
          supplier_id: string
          updated_at: string
          wagon_number: string
        }
        ComputedFields: never
        Insert: {
          arrival_date?: string
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          declared_tons?: number | null
          fuel_cost_per_haul?: number | null
          id?: string
          notes?: string | null
          pickup_location_id?: string | null
          real_cost_per_ton?: number | null
          status?: string
          supplier_id: string
          updated_at?: string
          wagon_number: string
        }
        Update: {
          arrival_date?: string
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          declared_tons?: number | null
          fuel_cost_per_haul?: number | null
          id?: string
          notes?: string | null
          pickup_location_id?: string | null
          real_cost_per_ton?: number | null
          status?: string
          supplier_id?: string
          updated_at?: string
          wagon_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_wagons_pickup_location_id_fkey"
            columns: ["pickup_location_id"]
            isOneToOne: false
            referencedRelation: "pickup_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_wagons_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "import_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_batches: {
        Row: {
          batch_no: number
          created_at: string
          created_by: string | null
          delivered_at: string | null
          id: string
          lead_id: string
          notes: string | null
          status: string
          tons: number
          transport_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_no: number
          created_at?: string
          created_by?: string | null
          delivered_at?: string | null
          id?: string
          lead_id: string
          notes?: string | null
          status?: string
          tons: number
          transport_id?: string | null
          updated_at?: string
        }
        Update: {
          batch_no?: number
          created_at?: string
          created_by?: string | null
          delivered_at?: string | null
          id?: string
          lead_id?: string
          notes?: string | null
          status?: string
          tons?: number
          transport_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_batches_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_batches_transport_id_fkey"
            columns: ["transport_id"]
            isOneToOne: false
            referencedRelation: "transports"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          edited: boolean
          id: string
          lead_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          edited?: boolean
          id?: string
          lead_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          edited?: boolean
          id?: string
          lead_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_notes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_statuses: {
        Row: {
          color: string
          created_at: string
          is_active: boolean
          is_system: boolean
          key: string
          label: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          is_active?: boolean
          is_system?: boolean
          key: string
          label: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          is_active?: boolean
          is_system?: boolean
          key?: string
          label?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      leads: {
        Row: {
          access_tight: boolean
          access_tonnage_limit: string | null
          access_unpaved: boolean
          affiliate_partner_id: string | null
          assigned_to: string | null
          city: string | null
          created_at: string
          cycle_days: number | null
          deleted_at: string | null
          deleted_by: string | null
          deleted_reason: string | null
          delivered_at: string | null
          delivery_window: string | null
          driver_settled_at: string | null
          driver_settled_by: string | null
          email: string | null
          first_name: string | null
          has_unloading_equipment: boolean
          id: string
          invoice_address: string | null
          invoice_company: string | null
          invoice_nip: string | null
          invoice_number: string | null
          is_b2b_kurnik: boolean
          last_name: string | null
          lead_number: string | null
          name: string
          notes: string | null
          parent_lead_id: string | null
          payment_amount_gross: number | null
          payment_method: string | null
          payment_reminded_at: string | null
          payment_status: string | null
          phone: string | null
          pooling_enabled: boolean
          pooling_km_from_base: number | null
          pooling_lat: number | null
          pooling_lng: number | null
          pooling_status: string
          pooling_wait_until: string | null
          postal_code: string | null
          price_per_ton_net: number | null
          priority: number
          product: Database["public"]["Enums"]["product_type"] | null
          quantity: number | null
          receipt_issued: boolean
          receipt_number: string | null
          reservation_status: string
          sales_vat_rate: number
          sold_units: number | null
          source: Database["public"]["Enums"]["lead_source"]
          status: Database["public"]["Enums"]["lead_status"]
          status_changed_at: string | null
          status_key: string | null
          street: string | null
          transport_cost_gross: number | null
          transport_vat_rate: number
          updated_at: string
          urgent_no_fuel: boolean
        }
        ComputedFields: never
        Insert: {
          access_tight?: boolean
          access_tonnage_limit?: string | null
          access_unpaved?: boolean
          affiliate_partner_id?: string | null
          assigned_to?: string | null
          city?: string | null
          created_at?: string
          cycle_days?: number | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          delivered_at?: string | null
          delivery_window?: string | null
          driver_settled_at?: string | null
          driver_settled_by?: string | null
          email?: string | null
          first_name?: string | null
          has_unloading_equipment?: boolean
          id?: string
          invoice_address?: string | null
          invoice_company?: string | null
          invoice_nip?: string | null
          invoice_number?: string | null
          is_b2b_kurnik?: boolean
          last_name?: string | null
          lead_number?: string | null
          name: string
          notes?: string | null
          parent_lead_id?: string | null
          payment_amount_gross?: number | null
          payment_method?: string | null
          payment_reminded_at?: string | null
          payment_status?: string | null
          phone?: string | null
          pooling_enabled?: boolean
          pooling_km_from_base?: number | null
          pooling_lat?: number | null
          pooling_lng?: number | null
          pooling_status?: string
          pooling_wait_until?: string | null
          postal_code?: string | null
          price_per_ton_net?: number | null
          priority?: number
          product?: Database["public"]["Enums"]["product_type"] | null
          quantity?: number | null
          receipt_issued?: boolean
          receipt_number?: string | null
          reservation_status?: string
          sales_vat_rate?: number
          sold_units?: number | null
          source?: Database["public"]["Enums"]["lead_source"]
          status?: Database["public"]["Enums"]["lead_status"]
          status_changed_at?: string | null
          status_key?: string | null
          street?: string | null
          transport_cost_gross?: number | null
          transport_vat_rate?: number
          updated_at?: string
          urgent_no_fuel?: boolean
        }
        Update: {
          access_tight?: boolean
          access_tonnage_limit?: string | null
          access_unpaved?: boolean
          affiliate_partner_id?: string | null
          assigned_to?: string | null
          city?: string | null
          created_at?: string
          cycle_days?: number | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_reason?: string | null
          delivered_at?: string | null
          delivery_window?: string | null
          driver_settled_at?: string | null
          driver_settled_by?: string | null
          email?: string | null
          first_name?: string | null
          has_unloading_equipment?: boolean
          id?: string
          invoice_address?: string | null
          invoice_company?: string | null
          invoice_nip?: string | null
          invoice_number?: string | null
          is_b2b_kurnik?: boolean
          last_name?: string | null
          lead_number?: string | null
          name?: string
          notes?: string | null
          parent_lead_id?: string | null
          payment_amount_gross?: number | null
          payment_method?: string | null
          payment_reminded_at?: string | null
          payment_status?: string | null
          phone?: string | null
          pooling_enabled?: boolean
          pooling_km_from_base?: number | null
          pooling_lat?: number | null
          pooling_lng?: number | null
          pooling_status?: string
          pooling_wait_until?: string | null
          postal_code?: string | null
          price_per_ton_net?: number | null
          priority?: number
          product?: Database["public"]["Enums"]["product_type"] | null
          quantity?: number | null
          receipt_issued?: boolean
          receipt_number?: string | null
          reservation_status?: string
          sales_vat_rate?: number
          sold_units?: number | null
          source?: Database["public"]["Enums"]["lead_source"]
          status?: Database["public"]["Enums"]["lead_status"]
          status_changed_at?: string | null
          status_key?: string | null
          street?: string | null
          transport_cost_gross?: number | null
          transport_vat_rate?: number
          updated_at?: string
          urgent_no_fuel?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "leads_affiliate_partner_id_fkey"
            columns: ["affiliate_partner_id"]
            isOneToOne: false
            referencedRelation: "affiliate_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_parent_lead_id_fkey"
            columns: ["parent_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_status_key_fkey"
            columns: ["status_key"]
            isOneToOne: false
            referencedRelation: "lead_statuses"
            referencedColumns: ["key"]
          },
        ]
      }
      offer_templates: {
        Row: {
          body: string
          channel: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          product: string | null
          subject: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          channel?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          product?: string | null
          subject?: string | null
          updated_at?: string
        }
        Update: {
          body?: string
          channel?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          product?: string | null
          subject?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pickup_locations: {
        Row: {
          address: string
          created_at: string
          created_by: string | null
          default_km: number | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          created_at?: string
          created_by?: string | null
          default_km?: number | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          address?: string
          created_at?: string
          created_by?: string | null
          default_km?: number | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      poultry_farm_settings: {
        Row: {
          affiliate_partner_id: string | null
          cycle_days: number | null
          default_tons: number | null
          farm_key: string
          price_per_ton_net: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          affiliate_partner_id?: string | null
          cycle_days?: number | null
          default_tons?: number | null
          farm_key: string
          price_per_ton_net?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          affiliate_partner_id?: string | null
          cycle_days?: number | null
          default_tons?: number | null
          farm_key?: string
          price_per_ton_net?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      poultry_reminders: {
        Row: {
          assigned_to: string | null
          created_at: string
          farm_name: string
          id: string
          lead_id: string
          new_lead_id: string | null
          notes: string | null
          reminder_date: string
          status: string
          tonnage: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          farm_name: string
          id?: string
          lead_id: string
          new_lead_id?: string | null
          notes?: string | null
          reminder_date: string
          status?: string
          tonnage?: number | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          farm_name?: string
          id?: string
          lead_id?: string
          new_lead_id?: string | null
          notes?: string | null
          reminder_date?: string
          status?: string
          tonnage?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "poultry_reminders_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poultry_reminders_new_lead_id_fkey"
            columns: ["new_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      product_definitions: {
        Row: {
          active: boolean
          code: string
          created_at: string
          id: string
          label: string
          notes: string | null
          packaging: string | null
          unit_weight_kg: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          id?: string
          label: string
          notes?: string | null
          packaging?: string | null
          unit_weight_kg?: number | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          id?: string
          label?: string
          notes?: string | null
          packaging?: string | null
          unit_weight_kg?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      stock_events: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          lead_id: string | null
          note: string | null
          product: Database["public"]["Enums"]["product_type"]
          quantity: number
          reference: string | null
          txn_type: Database["public"]["Enums"]["stock_txn_type"]
          units: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          lead_id?: string | null
          note?: string | null
          product: Database["public"]["Enums"]["product_type"]
          quantity: number
          reference?: string | null
          txn_type: Database["public"]["Enums"]["stock_txn_type"]
          units?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          lead_id?: string | null
          note?: string | null
          product?: Database["public"]["Enums"]["product_type"]
          quantity?: number
          reference?: string | null
          txn_type?: Database["public"]["Enums"]["stock_txn_type"]
          units?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_lot_consumptions: {
        Row: {
          cost: number
          created_at: string
          id: string
          lead_id: string | null
          lot_id: string
          product: Database["public"]["Enums"]["product_type"]
          quantity: number
          stock_event_id: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          cost: number
          created_at?: string
          id?: string
          lead_id?: string | null
          lot_id: string
          product: Database["public"]["Enums"]["product_type"]
          quantity: number
          stock_event_id?: string | null
          unit_price: number
        }
        Update: {
          cost?: number
          created_at?: string
          id?: string
          lead_id?: string | null
          lot_id?: string
          product?: Database["public"]["Enums"]["product_type"]
          quantity?: number
          stock_event_id?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_lot_consumptions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_lot_consumptions_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "stock_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_lot_consumptions_stock_event_id_fkey"
            columns: ["stock_event_id"]
            isOneToOne: false
            referencedRelation: "stock_events"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_lots: {
        Row: {
          created_at: string
          created_by: string | null
          fuel_cost: number | null
          fuel_expense_id: string | null
          id: string
          import_wagon_id: string | null
          invoice_number: string | null
          note: string | null
          pickup_location_id: string | null
          product: Database["public"]["Enums"]["product_type"]
          quantity: number
          remaining_quantity: number
          remaining_units: number | null
          stock_event_id: string | null
          supplier: string | null
          transport_km: number | null
          unit_price: number
          units: number | null
          updated_at: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          fuel_cost?: number | null
          fuel_expense_id?: string | null
          id?: string
          import_wagon_id?: string | null
          invoice_number?: string | null
          note?: string | null
          pickup_location_id?: string | null
          product: Database["public"]["Enums"]["product_type"]
          quantity: number
          remaining_quantity?: number
          remaining_units?: number | null
          stock_event_id?: string | null
          supplier?: string | null
          transport_km?: number | null
          unit_price?: number
          units?: number | null
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          fuel_cost?: number | null
          fuel_expense_id?: string | null
          id?: string
          import_wagon_id?: string | null
          invoice_number?: string | null
          note?: string | null
          pickup_location_id?: string | null
          product?: Database["public"]["Enums"]["product_type"]
          quantity?: number
          remaining_quantity?: number
          remaining_units?: number | null
          stock_event_id?: string | null
          supplier?: string | null
          transport_km?: number | null
          unit_price?: number
          units?: number | null
          updated_at?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_lots_fuel_expense_id_fkey"
            columns: ["fuel_expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_lots_import_wagon_id_fkey"
            columns: ["import_wagon_id"]
            isOneToOne: false
            referencedRelation: "import_wagons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_lots_pickup_location_id_fkey"
            columns: ["pickup_location_id"]
            isOneToOne: false
            referencedRelation: "pickup_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_lots_stock_event_id_fkey"
            columns: ["stock_event_id"]
            isOneToOne: false
            referencedRelation: "stock_events"
            referencedColumns: ["id"]
          },
        ]
      }
      system_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      telegram_chats: {
        Row: {
          chat_id: string
          created_at: string
          id: string
          is_whitelisted: boolean
          label: string | null
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          created_at?: string
          id?: string
          is_whitelisted?: boolean
          label?: string | null
        }
        Update: {
          chat_id?: string
          created_at?: string
          id?: string
          is_whitelisted?: boolean
          label?: string | null
        }
        Relationships: []
      }
      telegram_flow_state: {
        Row: {
          chat_id: string
          flow: string
          payload: NonNullable<Json>
          step: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          flow: string
          payload?: NonNullable<Json>
          step: string
          updated_at?: string
        }
        Update: {
          chat_id?: string
          flow?: string
          payload?: NonNullable<Json>
          step?: string
          updated_at?: string
        }
        Relationships: []
      }
      transport_draft_items: {
        Row: {
          batch_id: string | null
          created_at: string
          draft_id: string
          id: string
          lead_id: string
          stop_order: number
          tons: number
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          created_at?: string
          draft_id: string
          id?: string
          lead_id: string
          stop_order?: number
          tons?: number
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          draft_id?: string
          id?: string
          lead_id?: string
          stop_order?: number
          tons?: number
        }
        Relationships: [
          {
            foreignKeyName: "transport_draft_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "lead_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transport_draft_items_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "transport_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transport_draft_items_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      transport_drafts: {
        Row: {
          capacity_tons: number
          cost_per_km: number | null
          created_at: string
          created_by: string | null
          delivery_window: string | null
          id: string
          name: string
          notes: string | null
          route_cost: number | null
          route_km: number | null
          route_minutes: number | null
          scheduled_date: string | null
          status: string
          transport_id: string | null
          updated_at: string
          vehicle_class: string
        }
        ComputedFields: never
        Insert: {
          capacity_tons?: number
          cost_per_km?: number | null
          created_at?: string
          created_by?: string | null
          delivery_window?: string | null
          id?: string
          name: string
          notes?: string | null
          route_cost?: number | null
          route_km?: number | null
          route_minutes?: number | null
          scheduled_date?: string | null
          status?: string
          transport_id?: string | null
          updated_at?: string
          vehicle_class?: string
        }
        Update: {
          capacity_tons?: number
          cost_per_km?: number | null
          created_at?: string
          created_by?: string | null
          delivery_window?: string | null
          id?: string
          name?: string
          notes?: string | null
          route_cost?: number | null
          route_km?: number | null
          route_minutes?: number | null
          scheduled_date?: string | null
          status?: string
          transport_id?: string | null
          updated_at?: string
          vehicle_class?: string
        }
        Relationships: [
          {
            foreignKeyName: "transport_drafts_transport_id_fkey"
            columns: ["transport_id"]
            isOneToOne: false
            referencedRelation: "transports"
            referencedColumns: ["id"]
          },
        ]
      }
      transport_items: {
        Row: {
          address: string | null
          batch_id: string | null
          created_at: string
          id: string
          lead_id: string | null
          product: Database["public"]["Enums"]["product_type"]
          quantity: number
          transport_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          batch_id?: string | null
          created_at?: string
          id?: string
          lead_id?: string | null
          product: Database["public"]["Enums"]["product_type"]
          quantity: number
          transport_id: string
        }
        Update: {
          address?: string | null
          batch_id?: string | null
          created_at?: string
          id?: string
          lead_id?: string | null
          product?: Database["public"]["Enums"]["product_type"]
          quantity?: number
          transport_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transport_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "lead_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transport_items_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transport_items_transport_id_fkey"
            columns: ["transport_id"]
            isOneToOne: false
            referencedRelation: "transports"
            referencedColumns: ["id"]
          },
        ]
      }
      transport_pool_items: {
        Row: {
          created_at: string
          detour_km: number | null
          id: string
          lead_id: string
          pool_id: string
          share_cost: number | null
          stop_order: number | null
          tons: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detour_km?: number | null
          id?: string
          lead_id: string
          pool_id: string
          share_cost?: number | null
          stop_order?: number | null
          tons: number
        }
        Update: {
          created_at?: string
          detour_km?: number | null
          id?: string
          lead_id?: string
          pool_id?: string
          share_cost?: number | null
          stop_order?: number | null
          tons?: number
        }
        Relationships: [
          {
            foreignKeyName: "transport_pool_items_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transport_pool_items_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "transport_pools"
            referencedColumns: ["id"]
          },
        ]
      }
      transport_pools: {
        Row: {
          capacity_tons: number
          cost_per_ton: number | null
          created_at: string
          created_by: string | null
          estimated_cost: number | null
          estimated_km: number | null
          id: string
          name: string
          notes: string | null
          route_from: string
          route_to: string
          status: string
          total_tons: number
          transport_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity_tons?: number
          cost_per_ton?: number | null
          created_at?: string
          created_by?: string | null
          estimated_cost?: number | null
          estimated_km?: number | null
          id?: string
          name: string
          notes?: string | null
          route_from?: string
          route_to: string
          status?: string
          total_tons?: number
          transport_id?: string | null
          updated_at?: string
        }
        Update: {
          capacity_tons?: number
          cost_per_ton?: number | null
          created_at?: string
          created_by?: string | null
          estimated_cost?: number | null
          estimated_km?: number | null
          id?: string
          name?: string
          notes?: string | null
          route_from?: string
          route_to?: string
          status?: string
          total_tons?: number
          transport_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "transport_pools_transport_id_fkey"
            columns: ["transport_id"]
            isOneToOne: false
            referencedRelation: "transports"
            referencedColumns: ["id"]
          },
        ]
      }
      transports: {
        Row: {
          capacity_kg: number | null
          city: string | null
          created_at: string
          destination_address: string | null
          driver: string | null
          id: string
          notes: string | null
          pool_id: string | null
          postal_code: string | null
          scheduled_date: string
          status: Database["public"]["Enums"]["transport_status"]
          telegram_alert_sent_at: string | null
          telegram_t4_sent_at: string | null
          telegram_t7_sent_at: string | null
          updated_at: string
          vehicle: string | null
          zone: string | null
        }
        ComputedFields: never
        Insert: {
          capacity_kg?: number | null
          city?: string | null
          created_at?: string
          destination_address?: string | null
          driver?: string | null
          id?: string
          notes?: string | null
          pool_id?: string | null
          postal_code?: string | null
          scheduled_date: string
          status?: Database["public"]["Enums"]["transport_status"]
          telegram_alert_sent_at?: string | null
          telegram_t4_sent_at?: string | null
          telegram_t7_sent_at?: string | null
          updated_at?: string
          vehicle?: string | null
          zone?: string | null
        }
        Update: {
          capacity_kg?: number | null
          city?: string | null
          created_at?: string
          destination_address?: string | null
          driver?: string | null
          id?: string
          notes?: string | null
          pool_id?: string | null
          postal_code?: string | null
          scheduled_date?: string
          status?: Database["public"]["Enums"]["transport_status"]
          telegram_alert_sent_at?: string | null
          telegram_t4_sent_at?: string | null
          telegram_t7_sent_at?: string | null
          updated_at?: string
          vehicle?: string | null
          zone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transports_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "transport_pools"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      warehouses: {
        Row: {
          address_line: string | null
          city: string | null
          country: string | null
          created_at: string
          id: string
          is_default: boolean
          name: string
          notes: string | null
          postal_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_line?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          notes?: string | null
          postal_code?: string | null
          updated_at?: string
        }
        Update: {
          address_line?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          notes?: string | null
          postal_code?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      stock_balance: {
        Row: {
          available: number | null
          physical: number | null
          physical_units: number | null
          product: Database["public"]["Enums"]["product_type"] | null
          reserved: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      apply_import_wagon_cost: {
        Args: { _cost_per_ton: number; _wagon_id: string }
        Returns: number
      }
      cancel_lead: {
        Args: { _lead_id: string; _reason?: string }
        Returns: undefined
      }
      close_import_wagon: { Args: { _wagon_id: string }; Returns: Json }
      create_backup: { Args: { _kind?: string }; Returns: string }
      fulfill_lead_stock: { Args: { _lead_id: string }; Returns: Json }
      get_import_wagon_briefs: {
        Args: { _ids: string[] }
        Returns: {
          arrival_date: string
          id: string
          wagon_number: string
        }[]
      }
      get_lot_haul_dates: {
        Args: { _event_ids: string[] }
        Returns: {
          haul_date: string
          stock_event_id: string
        }[]
      }
      get_pending_import_hauls: {
        Args: Record<PropertyKey, never>
        Returns: {
          hauls: number
          tons: number
          units: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      list_external_carriers_min: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          id: string
          status: string
        }[]
      }
      list_fleet_drivers_min: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          status: string
        }[]
      }
      list_fleet_trailers_min: {
        Args: Record<PropertyKey, never>
        Returns: {
          capacity_tons: number
          id: string
          status: string
          trailer_type: string
        }[]
      }
      list_fleet_vehicles_min: {
        Args: Record<PropertyKey, never>
        Returns: {
          capacity_tons: number
          id: string
          status: string
        }[]
      }
      list_fuel_prices_min: {
        Args: Record<PropertyKey, never>
        Returns: {
          fetched_at: string
          fuel_type: string
        }[]
      }
      list_warehouses_min: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          id: string
          is_default: boolean
          name: string
        }[]
      }
      release_reservation_as_wydanie: {
        Args: { _lead_id: string }
        Returns: undefined
      }
      reserve_stock_for_lead: { Args: { _lead_id: string }; Returns: undefined }
      search_leads_global: {
        Args: { _q: string }
        Returns: {
          access_tight: boolean
          access_tonnage_limit: string | null
          access_unpaved: boolean
          affiliate_partner_id: string | null
          assigned_to: string | null
          city: string | null
          created_at: string
          cycle_days: number | null
          deleted_at: string | null
          deleted_by: string | null
          deleted_reason: string | null
          delivered_at: string | null
          delivery_window: string | null
          driver_settled_at: string | null
          driver_settled_by: string | null
          email: string | null
          first_name: string | null
          has_unloading_equipment: boolean
          id: string
          invoice_address: string | null
          invoice_company: string | null
          invoice_nip: string | null
          invoice_number: string | null
          is_b2b_kurnik: boolean
          last_name: string | null
          lead_number: string | null
          name: string
          notes: string | null
          parent_lead_id: string | null
          payment_amount_gross: number | null
          payment_method: string | null
          payment_reminded_at: string | null
          payment_status: string | null
          phone: string | null
          pooling_enabled: boolean
          pooling_km_from_base: number | null
          pooling_lat: number | null
          pooling_lng: number | null
          pooling_status: string
          pooling_wait_until: string | null
          postal_code: string | null
          price_per_ton_net: number | null
          priority: number
          product: Database["public"]["Enums"]["product_type"] | null
          quantity: number | null
          receipt_issued: boolean
          receipt_number: string | null
          reservation_status: string
          sales_vat_rate: number
          sold_units: number | null
          source: Database["public"]["Enums"]["lead_source"]
          status: Database["public"]["Enums"]["lead_status"]
          status_changed_at: string | null
          status_key: string | null
          street: string | null
          transport_cost_gross: number | null
          transport_vat_rate: number
          updated_at: string
          urgent_no_fuel: boolean
        }[]
        SetofOptions: {
          from: "*"
          to: "leads"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      settle_affiliate_commissions: {
        Args: {
          _commission_ids: string[]
          _method?: string
          _notes?: string
          _paid_at?: string
          _partner_id: string
        }
        Returns: Json
      }
      settle_lead_payment:
        | {
            Args: {
              _amount: number
              _collected: boolean
              _lead_id: string
              _method: string
              _skip_wydanie?: boolean
            }
            Returns: Json
          }
        | {
            Args: {
              _amount: number
              _collected: boolean
              _lead_id: string
              _method: string
              _new_status_key?: string
              _skip_wydanie?: boolean
            }
            Returns: Json
          }
        | {
            Args: {
              _amount: number
              _collected: boolean
              _lead_id: string
              _method: string
              _new_status_key?: string
              _sales_vat_rate?: number
              _skip_wydanie?: boolean
              _transport_cost_gross?: number
              _transport_vat_rate?: number
            }
            Returns: Json
          }
      settle_stock_lot_backorders: {
        Args: { _lot_id: string }
        Returns: number
      }
      sync_delivery_history: { Args: Record<PropertyKey, never>; Returns: Json }
    }
    Enums: {
      app_role:
        | "admin"
        | "sales"
        | "warehouse"
        | "transport"
        | "logistyk"
        | "partner"
      lead_source: "www" | "email" | "telefon" | "b2b" | "inne"
      lead_status: "nowy" | "w_kontakcie" | "oferta" | "wygrany" | "przegrany"
      product_type: "pellet_paleta" | "pellet_bigbag" | "inne"
      stock_txn_type:
        | "przyjecie"
        | "wydanie"
        | "rezerwacja"
        | "zwolnienie_rez"
        | "korekta"
      transport_status:
        | "planowany"
        | "potwierdzony"
        | "w_trasie"
        | "dostarczony"
        | "anulowany"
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
      app_role: [
        "admin",
        "sales",
        "warehouse",
        "transport",
        "logistyk",
        "partner",
      ],
      lead_source: ["www", "email", "telefon", "b2b", "inne"],
      lead_status: ["nowy", "w_kontakcie", "oferta", "wygrany", "przegrany"],
      product_type: ["pellet_paleta", "pellet_bigbag", "inne"],
      stock_txn_type: [
        "przyjecie",
        "wydanie",
        "rezerwacja",
        "zwolnienie_rez",
        "korekta",
      ],
      transport_status: [
        "planowany",
        "potwierdzony",
        "w_trasie",
        "dostarczony",
        "anulowany",
      ],
    },
  },
} as const
