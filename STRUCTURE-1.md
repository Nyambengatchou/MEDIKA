# MediKa SaaS — Architecture Complète
# Copyright: TOMI NGATCHOU Raphaël

medika-saas/
├── prisma/
│   └── schema.prisma              ✅ Schéma complet (voir fichier dédié)
│
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── register/page.tsx
│   │   │
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx          # Layout avec sidebar + topbar
│   │   │   ├── page.tsx            # Dashboard principal
│   │   │   ├── patients/
│   │   │   │   ├── page.tsx        # Liste patients
│   │   │   │   ├── [id]/page.tsx   # Fiche patient
│   │   │   │   └── new/page.tsx    # Créer patient
│   │   │   ├── appointments/
│   │   │   │   ├── page.tsx        # Agenda
│   │   │   │   └── [id]/page.tsx
│   │   │   ├── consultations/
│   │   │   │   ├── page.tsx
│   │   │   │   └── [id]/page.tsx
│   │   │   ├── prescriptions/
│   │   │   │   └── page.tsx
│   │   │   ├── invoices/
│   │   │   │   └── page.tsx
│   │   │   ├── lab/
│   │   │   │   └── page.tsx
│   │   │   ├── pharmacy/
│   │   │   │   └── page.tsx
│   │   │   ├── stats/
│   │   │   │   └── page.tsx
│   │   │   └── settings/
│   │   │       └── page.tsx
│   │   │
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   │   └── [...nextauth]/route.ts
│   │   │   ├── patients/
│   │   │   │   ├── route.ts           # GET list, POST create
│   │   │   │   └── [id]/route.ts      # GET, PUT, DELETE
│   │   │   ├── appointments/
│   │   │   │   ├── route.ts
│   │   │   │   └── [id]/route.ts
│   │   │   ├── consultations/
│   │   │   │   ├── route.ts
│   │   │   │   └── [id]/route.ts
│   │   │   ├── prescriptions/
│   │   │   │   └── route.ts
│   │   │   ├── invoices/
│   │   │   │   ├── route.ts
│   │   │   │   └── [id]/pdf/route.ts  # PDF export
│   │   │   ├── lab/
│   │   │   │   └── route.ts
│   │   │   ├── pharmacy/
│   │   │   │   └── route.ts
│   │   │   ├── stripe/
│   │   │   │   ├── webhook/route.ts
│   │   │   │   └── checkout/route.ts
│   │   │   ├── stats/
│   │   │   │   └── route.ts
│   │   │   └── upload/
│   │   │       └── route.ts           # S3 upload
│   │   │
│   │   ├── layout.tsx
│   │   └── globals.css
│   │
│   ├── components/
│   │   ├── ui/                        # Shadcn components
│   │   │   ├── button.tsx
│   │   │   ├── input.tsx
│   │   │   ├── dialog.tsx
│   │   │   ├── table.tsx
│   │   │   ├── badge.tsx
│   │   │   └── ...
│   │   ├── layout/
│   │   │   ├── Sidebar.tsx
│   │   │   ├── TopBar.tsx
│   │   │   └── Footer.tsx
│   │   ├── dashboard/
│   │   │   ├── StatCard.tsx
│   │   │   ├── BarChart.tsx
│   │   │   ├── DonutChart.tsx
│   │   │   └── AppointmentList.tsx
│   │   ├── patients/
│   │   │   ├── PatientCard.tsx
│   │   │   ├── PatientForm.tsx
│   │   │   └── PatientTable.tsx
│   │   ├── consultations/
│   │   │   ├── ConsultationForm.tsx
│   │   │   └── VitalSignsForm.tsx
│   │   ├── prescriptions/
│   │   │   └── PrescriptionForm.tsx
│   │   ├── invoices/
│   │   │   ├── InvoiceForm.tsx
│   │   │   └── InvoicePDF.tsx
│   │   └── shared/
│   │       ├── SearchBar.tsx
│   │       ├── FileUpload.tsx
│   │       └── LoadingSpinner.tsx
│   │
│   ├── lib/
│   │   ├── prisma.ts                  # Prisma singleton
│   │   ├── auth.ts                    # NextAuth config
│   │   ├── stripe.ts                  # Stripe client
│   │   ├── s3.ts                      # S3 upload helpers
│   │   ├── sms.ts                     # SMS API (Twilio/Infobip)
│   │   ├── email.ts                   # Email (Resend/SendGrid)
│   │   ├── whatsapp.ts                # WhatsApp Business API
│   │   ├── pdf.ts                     # PDF generation (PDFKit)
│   │   ├── tenant.ts                  # Multi-tenant helpers
│   │   └── utils.ts                   # General utilities
│   │
│   ├── hooks/
│   │   ├── useClinic.ts
│   │   ├── usePatients.ts
│   │   ├── useAppointments.ts
│   │   └── useSubscription.ts
│   │
│   ├── types/
│   │   ├── index.ts
│   │   ├── patient.ts
│   │   ├── consultation.ts
│   │   └── invoice.ts
│   │
│   └── middleware.ts                  # Auth + tenant middleware
│
├── public/
│   └── logo.svg
│
├── .env.example
├── .env.local
├── next.config.js
├── tailwind.config.ts
├── tsconfig.json
└── package.json
