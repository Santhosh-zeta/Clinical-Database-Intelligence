
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "admissions": {
                  Row: {
                    "admitted_at": string,"attending_id": string | null,"bed_id": string | null,"created_at": string,"created_by": string | null,"diagnosis": string | null,"discharge_summary": string | null,"discharged_at": string | null,"id": string,"last_vitals_at": string | null,"latest_ews_category": Database["public"]['Enums']["ews_category"] | null,"latest_ews_score": number | null,"notes": string | null,"organization_id": string,"patient_id": string,"reason": string | null,"status": Database["public"]['Enums']["admission_status"],"updated_at": string,"ward_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admitted_at"?: string,"attending_id"?: string | null,"bed_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"diagnosis"?: string | null,"discharge_summary"?: string | null,"discharged_at"?: string | null,"id"?: string,"last_vitals_at"?: string | null,"latest_ews_category"?: Database["public"]['Enums']["ews_category"] | null,"latest_ews_score"?: number | null,"notes"?: string | null,"organization_id": string,"patient_id": string,"reason"?: string | null,"status"?: Database["public"]['Enums']["admission_status"],"updated_at"?: string,"ward_id"?: string | null
                  }
                  Update: {
                    "admitted_at"?: string,"attending_id"?: string | null,"bed_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"diagnosis"?: string | null,"discharge_summary"?: string | null,"discharged_at"?: string | null,"id"?: string,"last_vitals_at"?: string | null,"latest_ews_category"?: Database["public"]['Enums']["ews_category"] | null,"latest_ews_score"?: number | null,"notes"?: string | null,"organization_id"?: string,"patient_id"?: string,"reason"?: string | null,"status"?: Database["public"]['Enums']["admission_status"],"updated_at"?: string,"ward_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "admissions_attending_id_fkey"
      columns: ["attending_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "admissions_bed_id_fkey"
      columns: ["bed_id"]
isOneToOne: false
      referencedRelation: "beds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "admissions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "admissions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "admissions_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "admissions_ward_id_fkey"
      columns: ["ward_id"]
isOneToOne: false
      referencedRelation: "wards"
      referencedColumns: ["id"]
    }
                  ]
                },"alerts": {
                  Row: {
                    "acknowledged_at": string | null,"acknowledged_by": string | null,"admission_id": string | null,"alert_type": Database["public"]['Enums']["alert_type"],"id": string,"message": string,"metadata": NonNullable<Json>,"organization_id": string,"patient_id": string | null,"resolution_note": string | null,"resolved_at": string | null,"resolved_by": string | null,"response_deadline": string | null,"severity": Database["public"]['Enums']["alert_severity"],"status": Database["public"]['Enums']["alert_status"],"title": string,"triggered_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"admission_id"?: string | null,"alert_type": Database["public"]['Enums']["alert_type"],"id"?: string,"message": string,"metadata"?: NonNullable<Json>,"organization_id": string,"patient_id"?: string | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"response_deadline"?: string | null,"severity"?: Database["public"]['Enums']["alert_severity"],"status"?: Database["public"]['Enums']["alert_status"],"title": string,"triggered_at"?: string
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"admission_id"?: string | null,"alert_type"?: Database["public"]['Enums']["alert_type"],"id"?: string,"message"?: string,"metadata"?: NonNullable<Json>,"organization_id"?: string,"patient_id"?: string | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"response_deadline"?: string | null,"severity"?: Database["public"]['Enums']["alert_severity"],"status"?: Database["public"]['Enums']["alert_status"],"title"?: string,"triggered_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "alerts_acknowledged_by_fkey"
      columns: ["acknowledged_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "alerts_admission_id_fkey"
      columns: ["admission_id"]
isOneToOne: false
      referencedRelation: "admissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "alerts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "alerts_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "alerts_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ambulances": {
                  Row: {
                    "call_sign": string,"crew": string | null,"destination": string | null,"eta_minutes": number | null,"id": string,"lat": number | null,"lng": number | null,"organization_id": string,"patient_name": string | null,"status": string,"updated_at": string,"vehicle_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "call_sign": string,"crew"?: string | null,"destination"?: string | null,"eta_minutes"?: number | null,"id"?: string,"lat"?: number | null,"lng"?: number | null,"organization_id": string,"patient_name"?: string | null,"status"?: string,"updated_at"?: string,"vehicle_type"?: string
                  }
                  Update: {
                    "call_sign"?: string,"crew"?: string | null,"destination"?: string | null,"eta_minutes"?: number | null,"id"?: string,"lat"?: number | null,"lng"?: number | null,"organization_id"?: string,"patient_name"?: string | null,"status"?: string,"updated_at"?: string,"vehicle_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ambulances_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "created_at": string,"created_by": string | null,"doctor_id": string | null,"duration_minutes": number,"id": string,"location": string | null,"organization_id": string,"patient_id": string,"reason": string | null,"scheduled_at": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"doctor_id"?: string | null,"duration_minutes"?: number,"id"?: string,"location"?: string | null,"organization_id": string,"patient_id": string,"reason"?: string | null,"scheduled_at": string,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"doctor_id"?: string | null,"duration_minutes"?: number,"id"?: string,"location"?: string | null,"organization_id"?: string,"patient_id"?: string,"reason"?: string | null,"scheduled_at"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_doctor_id_fkey"
      columns: ["doctor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"id": number,"new_data": Json | null,"old_data": Json | null,"organization_id": string | null,"record_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"organization_id"?: string | null,"record_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"organization_id"?: string | null,"record_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"beds": {
                  Row: {
                    "created_at": string,"id": string,"is_icu": boolean,"label": string,"organization_id": string,"status": Database["public"]['Enums']["bed_status"],"updated_at": string,"ward_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_icu"?: boolean,"label": string,"organization_id": string,"status"?: Database["public"]['Enums']["bed_status"],"updated_at"?: string,"ward_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_icu"?: boolean,"label"?: string,"organization_id"?: string,"status"?: Database["public"]['Enums']["bed_status"],"updated_at"?: string,"ward_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "beds_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "beds_ward_id_fkey"
      columns: ["ward_id"]
isOneToOne: false
      referencedRelation: "wards"
      referencedColumns: ["id"]
    }
                  ]
                },"consults": {
                  Row: {
                    "admission_id": string | null,"assigned_to": string | null,"completed_at": string | null,"created_at": string,"findings": string | null,"id": string,"organization_id": string,"patient_id": string,"priority": string,"reason": string,"recommendations": string | null,"requested_by": string | null,"specialty": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_id"?: string | null,"assigned_to"?: string | null,"completed_at"?: string | null,"created_at"?: string,"findings"?: string | null,"id"?: string,"organization_id": string,"patient_id": string,"priority"?: string,"reason": string,"recommendations"?: string | null,"requested_by"?: string | null,"specialty": string,"status"?: string
                  }
                  Update: {
                    "admission_id"?: string | null,"assigned_to"?: string | null,"completed_at"?: string | null,"created_at"?: string,"findings"?: string | null,"id"?: string,"organization_id"?: string,"patient_id"?: string,"priority"?: string,"reason"?: string,"recommendations"?: string | null,"requested_by"?: string | null,"specialty"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "consults_admission_id_fkey"
      columns: ["admission_id"]
isOneToOne: false
      referencedRelation: "admissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consults_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consults_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consults_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consults_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"name": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name": string,"organization_id": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "departments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"diagnoses": {
                  Row: {
                    "admission_id": string | null,"created_at": string,"description": string,"doctor_id": string | null,"icd10_code": string | null,"id": string,"kind": string,"organization_id": string,"patient_id": string,"severity": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_id"?: string | null,"created_at"?: string,"description": string,"doctor_id"?: string | null,"icd10_code"?: string | null,"id"?: string,"kind"?: string,"organization_id": string,"patient_id": string,"severity"?: string
                  }
                  Update: {
                    "admission_id"?: string | null,"created_at"?: string,"description"?: string,"doctor_id"?: string | null,"icd10_code"?: string | null,"id"?: string,"kind"?: string,"organization_id"?: string,"patient_id"?: string,"severity"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "diagnoses_admission_id_fkey"
      columns: ["admission_id"]
isOneToOne: false
      referencedRelation: "admissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "diagnoses_doctor_id_fkey"
      columns: ["doctor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "diagnoses_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "diagnoses_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"drug_interactions": {
                  Row: {
                    "description": string,"drug_a": string,"drug_b": string,"id": string,"severity": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"drug_a": string,"drug_b": string,"id"?: string,"severity": string
                  }
                  Update: {
                    "description"?: string,"drug_a"?: string,"drug_b"?: string,"id"?: string,"severity"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "drug_interactions_drug_a_fkey"
      columns: ["drug_a"]
isOneToOne: false
      referencedRelation: "medications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "drug_interactions_drug_b_fkey"
      columns: ["drug_b"]
isOneToOne: false
      referencedRelation: "medications"
      referencedColumns: ["id"]
    }
                  ]
                },"ews_scores": {
                  Row: {
                    "admission_id": string,"bp_score": number,"calculated_at": string,"category": Database["public"]['Enums']["ews_category"],"consciousness_score": number,"hr_score": number,"id": number,"organization_id": string,"oxygen_score": number,"patient_id": string,"rr_score": number,"spo2_score": number,"temp_score": number,"total_score": number,"vitals_id": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_id": string,"bp_score"?: number,"calculated_at"?: string,"category": Database["public"]['Enums']["ews_category"],"consciousness_score"?: number,"hr_score"?: number,"id"?: never,"organization_id": string,"oxygen_score"?: number,"patient_id": string,"rr_score"?: number,"spo2_score"?: number,"temp_score"?: number,"total_score": number,"vitals_id"?: number | null
                  }
                  Update: {
                    "admission_id"?: string,"bp_score"?: number,"calculated_at"?: string,"category"?: Database["public"]['Enums']["ews_category"],"consciousness_score"?: number,"hr_score"?: number,"id"?: never,"organization_id"?: string,"oxygen_score"?: number,"patient_id"?: string,"rr_score"?: number,"spo2_score"?: number,"temp_score"?: number,"total_score"?: number,"vitals_id"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ews_scores_admission_id_fkey"
      columns: ["admission_id"]
isOneToOne: false
      referencedRelation: "admissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ews_scores_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ews_scores_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ews_scores_vitals_id_fkey"
      columns: ["vitals_id"]
isOneToOne: false
      referencedRelation: "vitals"
      referencedColumns: ["id"]
    }
                  ]
                },"handovers": {
                  Row: {
                    "author_id": string | null,"created_at": string,"id": string,"organization_id": string,"patient_updates": NonNullable<Json>,"shift": string,"summary": string,"ward_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"created_at"?: string,"id"?: string,"organization_id": string,"patient_updates"?: NonNullable<Json>,"shift": string,"summary": string,"ward_id"?: string | null
                  }
                  Update: {
                    "author_id"?: string | null,"created_at"?: string,"id"?: string,"organization_id"?: string,"patient_updates"?: NonNullable<Json>,"shift"?: string,"summary"?: string,"ward_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "handovers_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "handovers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "handovers_ward_id_fkey"
      columns: ["ward_id"]
isOneToOne: false
      referencedRelation: "wards"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"organization_id": string,"patient_id": string | null,"role": Database["public"]['Enums']["app_role"],"title": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id": string,"patient_id"?: string | null,"role": Database["public"]['Enums']["app_role"],"title"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id"?: string,"patient_id"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"title"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_patient_fk"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"invoice_items": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"invoice_id": string,"item_type": string,"organization_id": string,"quantity": number,"total": number | null,"unit_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description": string,"id"?: string,"invoice_id": string,"item_type": string,"organization_id": string,"quantity"?: number,"total"?: never,"unit_price": number
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"invoice_id"?: string,"item_type"?: string,"organization_id"?: string,"quantity"?: number,"total"?: never,"unit_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_items_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "admission_id": string | null,"created_at": string,"currency": string,"discount": number,"due_at": string | null,"id": string,"issued_at": string | null,"notes": string | null,"number": string,"organization_id": string,"paid_at": string | null,"patient_id": string,"status": string,"subtotal": number,"tax": number,"total": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_id"?: string | null,"created_at"?: string,"currency"?: string,"discount"?: number,"due_at"?: string | null,"id"?: string,"issued_at"?: string | null,"notes"?: string | null,"number"?: string,"organization_id": string,"paid_at"?: string | null,"patient_id": string,"status"?: string,"subtotal"?: number,"tax"?: number,"total"?: number,"updated_at"?: string
                  }
                  Update: {
                    "admission_id"?: string | null,"created_at"?: string,"currency"?: string,"discount"?: number,"due_at"?: string | null,"id"?: string,"issued_at"?: string | null,"notes"?: string | null,"number"?: string,"organization_id"?: string,"paid_at"?: string | null,"patient_id"?: string,"status"?: string,"subtotal"?: number,"tax"?: number,"total"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_admission_id_fkey"
      columns: ["admission_id"]
isOneToOne: false
      referencedRelation: "admissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_orders": {
                  Row: {
                    "admission_id": string | null,"clinical_notes": string | null,"collected_at": string | null,"completed_at": string | null,"id": string,"ordered_at": string,"ordered_by": string | null,"organization_id": string,"patient_id": string,"priority": string,"status": string,"test_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_id"?: string | null,"clinical_notes"?: string | null,"collected_at"?: string | null,"completed_at"?: string | null,"id"?: string,"ordered_at"?: string,"ordered_by"?: string | null,"organization_id": string,"patient_id": string,"priority"?: string,"status"?: string,"test_id": string
                  }
                  Update: {
                    "admission_id"?: string | null,"clinical_notes"?: string | null,"collected_at"?: string | null,"completed_at"?: string | null,"id"?: string,"ordered_at"?: string,"ordered_by"?: string | null,"organization_id"?: string,"patient_id"?: string,"priority"?: string,"status"?: string,"test_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_orders_admission_id_fkey"
      columns: ["admission_id"]
isOneToOne: false
      referencedRelation: "admissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_orders_ordered_by_fkey"
      columns: ["ordered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_orders_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_orders_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_orders_test_id_fkey"
      columns: ["test_id"]
isOneToOne: false
      referencedRelation: "lab_tests"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_results": {
                  Row: {
                    "id": string,"is_abnormal": boolean,"order_id": string,"organization_id": string,"parameter": string,"patient_id": string,"recorded_at": string,"recorded_by": string | null,"reference_range": string | null,"unit": string | null,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"is_abnormal"?: boolean,"order_id": string,"organization_id": string,"parameter": string,"patient_id": string,"recorded_at"?: string,"recorded_by"?: string | null,"reference_range"?: string | null,"unit"?: string | null,"value": string
                  }
                  Update: {
                    "id"?: string,"is_abnormal"?: boolean,"order_id"?: string,"organization_id"?: string,"parameter"?: string,"patient_id"?: string,"recorded_at"?: string,"recorded_by"?: string | null,"reference_range"?: string | null,"unit"?: string | null,"value"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_results_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "lab_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_results_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_results_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_results_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_tests": {
                  Row: {
                    "category": string | null,"id": string,"name": string,"organization_id": string | null,"price": number,"reference_range": string | null,"turnaround_hours": number,"unit": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"id"?: string,"name": string,"organization_id"?: string | null,"price"?: number,"reference_range"?: string | null,"turnaround_hours"?: number,"unit"?: string | null
                  }
                  Update: {
                    "category"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string | null,"price"?: number,"reference_range"?: string | null,"turnaround_hours"?: number,"unit"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_tests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"medication_administrations": {
                  Row: {
                    "administered_at": string,"administered_by": string | null,"dose_given": string,"id": string,"notes": string | null,"organization_id": string,"patient_id": string,"prescription_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "administered_at"?: string,"administered_by"?: string | null,"dose_given": string,"id"?: string,"notes"?: string | null,"organization_id": string,"patient_id": string,"prescription_id": string,"status"?: string
                  }
                  Update: {
                    "administered_at"?: string,"administered_by"?: string | null,"dose_given"?: string,"id"?: string,"notes"?: string | null,"organization_id"?: string,"patient_id"?: string,"prescription_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "medication_administrations_administered_by_fkey"
      columns: ["administered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medication_administrations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medication_administrations_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medication_administrations_prescription_id_fkey"
      columns: ["prescription_id"]
isOneToOne: false
      referencedRelation: "prescriptions"
      referencedColumns: ["id"]
    }
                  ]
                },"medication_suggestions": {
                  Row: {
                    "diagnosis_keyword": string,"dose": string | null,"frequency": string | null,"id": string,"medication_id": string,"priority": number,"route": string
                  }
                  ComputedFields: never
                  Insert: {
                    "diagnosis_keyword": string,"dose"?: string | null,"frequency"?: string | null,"id"?: string,"medication_id": string,"priority"?: number,"route"?: string
                  }
                  Update: {
                    "diagnosis_keyword"?: string,"dose"?: string | null,"frequency"?: string | null,"id"?: string,"medication_id"?: string,"priority"?: number,"route"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "medication_suggestions_medication_id_fkey"
      columns: ["medication_id"]
isOneToOne: false
      referencedRelation: "medications"
      referencedColumns: ["id"]
    }
                  ]
                },"medications": {
                  Row: {
                    "category": string | null,"created_at": string,"form": string | null,"generic_name": string | null,"id": string,"name": string,"organization_id": string | null,"unit_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"created_at"?: string,"form"?: string | null,"generic_name"?: string | null,"id"?: string,"name": string,"organization_id"?: string | null,"unit_price"?: number
                  }
                  Update: {
                    "category"?: string | null,"created_at"?: string,"form"?: string | null,"generic_name"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string | null,"unit_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "medications_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "created_at": string,"department_id": string | null,"id": string,"is_active": boolean,"organization_id": string,"role": Database["public"]['Enums']["app_role"],"title": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"department_id"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id": string,"role": Database["public"]['Enums']["app_role"],"title"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"department_id"?: string | null,"id"?: string,"is_active"?: boolean,"organization_id"?: string,"role"?: Database["public"]['Enums']["app_role"],"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"id": string,"is_read": boolean,"link": string | null,"organization_id": string,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"is_read"?: boolean,"link"?: string | null,"organization_id": string,"title": string,"type"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"is_read"?: boolean,"link"?: string | null,"organization_id"?: string,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_settings": {
                  Row: {
                    "alert_cooldown_minutes": number,"currency": string,"ews_high_threshold": number,"ews_urgent_threshold": number,"hr_max": number,"hr_min": number,"organization_id": string,"response_window_minutes": number,"rr_max": number,"rr_min": number,"sbp_max": number,"sbp_min": number,"spo2_min": number,"tax_rate": number,"temp_max": number,"temp_min": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alert_cooldown_minutes"?: number,"currency"?: string,"ews_high_threshold"?: number,"ews_urgent_threshold"?: number,"hr_max"?: number,"hr_min"?: number,"organization_id": string,"response_window_minutes"?: number,"rr_max"?: number,"rr_min"?: number,"sbp_max"?: number,"sbp_min"?: number,"spo2_min"?: number,"tax_rate"?: number,"temp_max"?: number,"temp_min"?: number,"updated_at"?: string
                  }
                  Update: {
                    "alert_cooldown_minutes"?: number,"currency"?: string,"ews_high_threshold"?: number,"ews_urgent_threshold"?: number,"hr_max"?: number,"hr_min"?: number,"organization_id"?: string,"response_window_minutes"?: number,"rr_max"?: number,"rr_min"?: number,"sbp_max"?: number,"sbp_min"?: number,"spo2_min"?: number,"tax_rate"?: number,"temp_max"?: number,"temp_min"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"logo_url": string | null,"name": string,"plan": Database["public"]['Enums']["org_plan"],"slug": string,"timezone": string,"type": Database["public"]['Enums']["org_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"logo_url"?: string | null,"name": string,"plan"?: Database["public"]['Enums']["org_plan"],"slug": string,"timezone"?: string,"type"?: Database["public"]['Enums']["org_type"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"logo_url"?: string | null,"name"?: string,"plan"?: Database["public"]['Enums']["org_plan"],"slug"?: string,"timezone"?: string,"type"?: Database["public"]['Enums']["org_type"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"patient_events": {
                  Row: {
                    "admission_id": string | null,"created_at": string,"created_by": string | null,"description": string | null,"event_type": string,"id": number,"metadata": NonNullable<Json>,"organization_id": string,"patient_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"event_type": string,"id"?: never,"metadata"?: NonNullable<Json>,"organization_id": string,"patient_id": string,"title": string
                  }
                  Update: {
                    "admission_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"event_type"?: string,"id"?: never,"metadata"?: NonNullable<Json>,"organization_id"?: string,"patient_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "patient_events_admission_id_fkey"
      columns: ["admission_id"]
isOneToOne: false
      referencedRelation: "admissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "patient_events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "patient_events_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "patient_events_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    }
                  ]
                },"patients": {
                  Row: {
                    "address": string | null,"allergies": string | null,"blood_group": string | null,"chronic_conditions": string | null,"created_at": string,"created_by": string | null,"date_of_birth": string,"email": string | null,"emergency_contact": string | null,"full_name": string,"gender": Database["public"]['Enums']["gender"],"id": string,"mrn": string,"organization_id": string,"phone": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"allergies"?: string | null,"blood_group"?: string | null,"chronic_conditions"?: string | null,"created_at"?: string,"created_by"?: string | null,"date_of_birth": string,"email"?: string | null,"emergency_contact"?: string | null,"full_name": string,"gender": Database["public"]['Enums']["gender"],"id"?: string,"mrn"?: string,"organization_id": string,"phone"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"allergies"?: string | null,"blood_group"?: string | null,"chronic_conditions"?: string | null,"created_at"?: string,"created_by"?: string | null,"date_of_birth"?: string,"email"?: string | null,"emergency_contact"?: string | null,"full_name"?: string,"gender"?: Database["public"]['Enums']["gender"],"id"?: string,"mrn"?: string,"organization_id"?: string,"phone"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "patients_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "patients_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "patients_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"prescriptions": {
                  Row: {
                    "admission_id": string | null,"created_at": string,"dose": string,"end_date": string | null,"frequency": string,"id": string,"medication_id": string,"notes": string | null,"organization_id": string,"patient_id": string,"prescribed_by": string | null,"quantity": number,"route": string,"start_date": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_id"?: string | null,"created_at"?: string,"dose": string,"end_date"?: string | null,"frequency": string,"id"?: string,"medication_id": string,"notes"?: string | null,"organization_id": string,"patient_id": string,"prescribed_by"?: string | null,"quantity"?: number,"route"?: string,"start_date"?: string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "admission_id"?: string | null,"created_at"?: string,"dose"?: string,"end_date"?: string | null,"frequency"?: string,"id"?: string,"medication_id"?: string,"notes"?: string | null,"organization_id"?: string,"patient_id"?: string,"prescribed_by"?: string | null,"quantity"?: number,"route"?: string,"start_date"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "prescriptions_admission_id_fkey"
      columns: ["admission_id"]
isOneToOne: false
      referencedRelation: "admissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_medication_id_fkey"
      columns: ["medication_id"]
isOneToOne: false
      referencedRelation: "medications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_prescribed_by_fkey"
      columns: ["prescribed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"email": string | null,"full_name": string | null,"id": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id": string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vitals": {
                  Row: {
                    "admission_id": string,"blood_glucose": number | null,"consciousness": Database["public"]['Enums']["consciousness"],"diastolic_bp": number | null,"heart_rate": number | null,"id": number,"notes": string | null,"on_oxygen": boolean,"organization_id": string,"patient_id": string,"recorded_at": string,"recorded_by": string | null,"respiratory_rate": number | null,"source": string,"spo2": number | null,"systolic_bp": number | null,"temperature": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admission_id": string,"blood_glucose"?: number | null,"consciousness"?: Database["public"]['Enums']["consciousness"],"diastolic_bp"?: number | null,"heart_rate"?: number | null,"id"?: never,"notes"?: string | null,"on_oxygen"?: boolean,"organization_id": string,"patient_id": string,"recorded_at"?: string,"recorded_by"?: string | null,"respiratory_rate"?: number | null,"source"?: string,"spo2"?: number | null,"systolic_bp"?: number | null,"temperature"?: number | null
                  }
                  Update: {
                    "admission_id"?: string,"blood_glucose"?: number | null,"consciousness"?: Database["public"]['Enums']["consciousness"],"diastolic_bp"?: number | null,"heart_rate"?: number | null,"id"?: never,"notes"?: string | null,"on_oxygen"?: boolean,"organization_id"?: string,"patient_id"?: string,"recorded_at"?: string,"recorded_by"?: string | null,"respiratory_rate"?: number | null,"source"?: string,"spo2"?: number | null,"systolic_bp"?: number | null,"temperature"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vitals_admission_id_fkey"
      columns: ["admission_id"]
isOneToOne: false
      referencedRelation: "admissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vitals_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vitals_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vitals_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"wards": {
                  Row: {
                    "created_at": string,"department_id": string | null,"floor": string | null,"id": string,"name": string,"organization_id": string,"price_per_day": number,"ward_type": Database["public"]['Enums']["ward_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"department_id"?: string | null,"floor"?: string | null,"id"?: string,"name": string,"organization_id": string,"price_per_day"?: number,"ward_type"?: Database["public"]['Enums']["ward_type"]
                  }
                  Update: {
                    "created_at"?: string,"department_id"?: string | null,"floor"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string,"price_per_day"?: number,"ward_type"?: Database["public"]['Enums']["ward_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "wards_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wards_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"acknowledge_alert":
{ Args: { "p_alert": string }; Returns: undefined
                           },
"admit_patient":
{ Args: { "p_attending"?: string,"p_bed": string,"p_diagnosis"?: string,"p_patient": string,"p_reason"?: string }; Returns: string
                           },
"check_interactions":
{ Args: { "p_medication": string,"p_patient": string }; Returns: {
              "description": string,"medication_name": string,"severity": string
            }[]
                           },
"create_organization":
{ Args: { "p_name": string,"p_type"?: Database["public"]['Enums']["org_type"] }; Returns: string
                           },
"dashboard_stats":
{ Args: { "p_org": string }; Returns: Json
                           },
"demo_profile":
{ Args: { "p_admission": string }; Returns: number
                           },
"discharge_patient":
{ Args: { "p_admission": string,"p_status"?: Database["public"]['Enums']["admission_status"],"p_summary"?: string }; Returns: string
                           },
"escalate_overdue_alerts":
{ Args: { "p_org": string }; Returns: number
                           },
"generate_invoice":
{ Args: { "p_admission": string }; Returns: string
                           },
"has_org_role":
{ Args: { "org": string,"roles": (Database["public"]['Enums']["app_role"])[] }; Returns: boolean
                           },
"is_clinician":
{ Args: { "org": string }; Returns: boolean
                           },
"is_my_patient":
{ Args: { "pid": string }; Returns: boolean
                           },
"is_org_admin":
{ Args: { "org": string }; Returns: boolean
                           },
"is_org_member":
{ Args: { "org": string }; Returns: boolean
                           },
"is_org_staff":
{ Args: { "org": string }; Returns: boolean
                           },
"log_patient_event":
{ Args: { "p_admission": string,"p_description"?: string,"p_metadata"?: Json,"p_org": string,"p_patient": string,"p_title": string,"p_type": string }; Returns: undefined
                           },
"my_pending_invitations":
{ Args: Record<PropertyKey, never>; Returns: {
              "expires_at": string,"id": string,"organization_id": string,"organization_name": string,"role": Database["public"]['Enums']["app_role"]
            }[]
                           },
"news2_components":
{ Args: { "consciousness": Database["public"]['Enums']["consciousness"],"hr": number,"on_oxygen": boolean,"rr": number,"sbp": number,"spo2": number,"temp": number }; Returns: {
              "bp_score": number,"consciousness_score": number,"hr_score": number,"oxygen_score": number,"rr_score": number,"spo2_score": number,"temp_score": number
            }[]
                           },
"next_vitals":
{ Args: { "p_prev_hr": number,"p_prev_rr": number,"p_prev_sbp": number,"p_prev_spo2": number,"p_prev_temp": number,"p_profile": number,"p_step": number }; Returns: {
              "dbp": number,"hr": number,"rr": number,"sbp": number,"spo2": number,"temp": number
            }[]
                           },
"recalculate_invoice":
{ Args: { "p_invoice": string }; Returns: undefined
                           },
"resolve_alert":
{ Args: { "p_alert": string,"p_note"?: string }; Returns: undefined
                           },
"seed_demo_data":
{ Args: { "p_org": string }; Returns: Json
                           },
"shares_org_with":
{ Args: { "other": string }; Returns: boolean
                           },
"simulate_vitals_tick":
{ Args: { "p_org": string }; Returns: number
                           },
"suggest_medications":
{ Args: { "p_diagnosis": string }; Returns: {
              "dose": string,"frequency": string,"medication_id": string,"medication_name": string,"priority": number,"route": string
            }[]
                           },
"transfer_patient":
{ Args: { "p_admission": string,"p_bed": string }; Returns: undefined
                           },
"vitals_trend":
{ Args: { "p_admission": string,"p_window"?: number }; Returns: {
              "delta": number,"n": number,"r2": number,"slope": number,"vital": string
            }[]
                           }
          }
          Enums: {
            "admission_status": "active"|"discharged"|"transferred"|"deceased","alert_severity": "low"|"medium"|"high"|"critical","alert_status": "active"|"acknowledged"|"escalated"|"resolved","alert_type": "EWS"|"THRESHOLD"|"TREND"|"MANUAL","app_role": "admin"|"doctor"|"nurse"|"head_nurse"|"lab_tech"|"receptionist"|"patient","bed_status": "available"|"occupied"|"cleaning"|"maintenance","consciousness": "alert"|"voice"|"pain"|"unresponsive"|"new_confusion","ews_category": "low"|"medium"|"high"|"urgent","gender": "male"|"female"|"other","org_plan": "starter"|"growth"|"enterprise","org_type": "hospital"|"clinic"|"diagnostic_center","ward_type": "general"|"icu"|"surgical"|"paediatric"|"maternity"|"emergency"|"oncology"|"cardiac"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "admission_status": ["active", "discharged", "transferred", "deceased"],"alert_severity": ["low", "medium", "high", "critical"],"alert_status": ["active", "acknowledged", "escalated", "resolved"],"alert_type": ["EWS", "THRESHOLD", "TREND", "MANUAL"],"app_role": ["admin", "doctor", "nurse", "head_nurse", "lab_tech", "receptionist", "patient"],"bed_status": ["available", "occupied", "cleaning", "maintenance"],"consciousness": ["alert", "voice", "pain", "unresponsive", "new_confusion"],"ews_category": ["low", "medium", "high", "urgent"],"gender": ["male", "female", "other"],"org_plan": ["starter", "growth", "enterprise"],"org_type": ["hospital", "clinic", "diagnostic_center"],"ward_type": ["general", "icu", "surgical", "paediatric", "maternity", "emergency", "oncology", "cardiac"]
          }
        }
} as const
