// ============================================================
// MediKa SaaS — Fichiers clés Backend
// Copyright: TOMI NGATCHOU Raphaël
// ============================================================

// ─── src/lib/prisma.ts ──────────────────────────────────────
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient({ log: ["error"] });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

// ─── src/lib/auth.ts ────────────────────────────────────────
import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 }, // 8h session
  pages: { signIn: "/login" },

  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Mot de passe", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
          include: { clinic: { include: { subscription: true } } },
        });

        if (!user || !user.passwordHash || !user.isActive) return null;

        // Check subscription status
        if (user.clinic?.subscription?.status === "SUSPENDED") {
          throw new Error("SUBSCRIPTION_SUSPENDED");
        }

        const valid = await bcrypt.compare(credentials.password, user.passwordHash);
        if (!valid) return null;

        // Update last login
        await prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });

        return {
          id: user.id,
          email: user.email,
          name: `${user.firstName} ${user.lastName}`,
          role: user.role,
          clinicId: user.clinicId ?? undefined,
          clinicName: user.clinic?.name,
        };
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as any).role;
        token.clinicId = (user as any).clinicId;
        token.clinicName = (user as any).clinicName;
      }
      return token;
    },
    async session({ session, token }) {
      if (token) {
        session.user.id = token.sub!;
        (session.user as any).role = token.role;
        (session.user as any).clinicId = token.clinicId;
        (session.user as any).clinicName = token.clinicName;
      }
      return session;
    },
  },
};

// ─── src/middleware.ts ──────────────────────────────────────
import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token;
    const path = req.nextUrl.pathname;

    // Super admin only routes
    if (path.startsWith("/admin") && token?.role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/unauthorized", req.url));
    }

    // Clinic admin only
    if (path.startsWith("/settings/clinic") && !["SUPER_ADMIN", "CLINIC_ADMIN"].includes(token?.role as string)) {
      return NextResponse.redirect(new URL("/unauthorized", req.url));
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token,
    },
  }
);

export const config = {
  matcher: ["/((?!login|register|api/auth|_next|favicon.ico).*)"],
};

// ─── src/lib/tenant.ts ─────────────────────────────────────
import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { prisma } from "./prisma";

/** Returns clinicId from session — throws if not found */
export async function getClinicId(): Promise<string> {
  const session = await getServerSession(authOptions);
  const clinicId = (session?.user as any)?.clinicId;
  if (!clinicId) throw new Error("UNAUTHORIZED");
  return clinicId;
}

/** Verifies resource belongs to clinic (prevents cross-tenant access) */
export async function assertClinicOwnership(table: string, id: string, clinicId: string) {
  const record = await (prisma as any)[table].findFirst({
    where: { id, clinicId },
    select: { id: true },
  });
  if (!record) throw new Error("NOT_FOUND");
}

/** Generates sequential patient number: P-2026-00042 */
export async function generatePatientNumber(clinicId: string): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.patient.count({ where: { clinicId } });
  return `P-${year}-${String(count + 1).padStart(5, "0")}`;
}

/** Generates invoice number: FACT-2026-00042 */
export async function generateInvoiceNumber(clinicId: string): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.invoice.count({ where: { clinicId } });
  return `FACT-${year}-${String(count + 1).padStart(5, "0")}`;
}

// ─── src/app/api/patients/route.ts ─────────────────────────
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClinicId } from "@/lib/tenant";
import { generatePatientNumber } from "@/lib/tenant";
import { auditLog } from "@/lib/audit";
import { z } from "zod";

const createPatientSchema = z.object({
  firstName: z.string().min(2),
  lastName: z.string().min(2),
  dateOfBirth: z.string().optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  bloodGroup: z.string().optional(),
  allergies: z.array(z.string()).optional(),
  emergencyName: z.string().optional(),
  emergencyPhone: z.string().optional(),
  emergencyRelation: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const clinicId = await getClinicId();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search");
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "20");

    const where = {
      clinicId,
      isActive: true,
      ...(search && {
        OR: [
          { firstName: { contains: search, mode: "insensitive" as const } },
          { lastName: { contains: search, mode: "insensitive" as const } },
          { phone: { contains: search } },
          { patientNumber: { contains: search } },
        ],
      }),
    };

    const [patients, total] = await prisma.$transaction([
      prisma.patient.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          patientNumber: true,
          firstName: true,
          lastName: true,
          dateOfBirth: true,
          gender: true,
          phone: true,
          bloodGroup: true,
          allergies: true,
          _count: { select: { consultations: true, appointments: true } },
        },
      }),
      prisma.patient.count({ where }),
    ]);

    return NextResponse.json({
      patients,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 401 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const clinicId = await getClinicId();
    const body = await req.json();
    const data = createPatientSchema.parse(body);

    // Check subscription limits
    const subscription = await prisma.subscription.findUnique({ where: { clinicId } });
    if (subscription) {
      const patientCount = await prisma.patient.count({ where: { clinicId } });
      if (patientCount >= subscription.maxPatients) {
        return NextResponse.json({ error: "PATIENT_LIMIT_REACHED" }, { status: 403 });
      }
    }

    const patientNumber = await generatePatientNumber(clinicId);

    const patient = await prisma.patient.create({
      data: {
        clinicId,
        patientNumber,
        ...data,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
      },
    });

    await auditLog({ clinicId, action: "CREATE", resource: "Patient", resourceId: patient.id });

    return NextResponse.json(patient, { status: 201 });
  } catch (err: any) {
    if (err.name === "ZodError") {
      return NextResponse.json({ error: "VALIDATION_ERROR", details: err.errors }, { status: 400 });
    }
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// ─── src/app/api/appointments/route.ts ─────────────────────
export async function GET_appointments(req: NextRequest) {
  const clinicId = await getClinicId();
  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date");
  const doctorId = searchParams.get("doctorId");

  const startOfDay = date ? new Date(date + "T00:00:00") : new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(startOfDay);
  endOfDay.setHours(23, 59, 59, 999);

  const appointments = await prisma.appointment.findMany({
    where: {
      clinicId,
      startTime: { gte: startOfDay, lte: endOfDay },
      ...(doctorId && { doctorId }),
    },
    include: {
      patient: { select: { firstName: true, lastName: true, phone: true } },
      doctor: { select: { firstName: true, lastName: true, specialty: true } },
    },
    orderBy: { startTime: "asc" },
  });

  return NextResponse.json(appointments);
}

// ─── src/app/api/stats/route.ts ────────────────────────────
export async function GET_stats(req: NextRequest) {
  const clinicId = await getClinicId();
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const [
    totalPatients,
    todayConsultations,
    monthlyRevenue,
    activeDoctors,
    pendingAppointments,
    lowStockCount,
  ] = await prisma.$transaction([
    prisma.patient.count({ where: { clinicId, isActive: true } }),
    prisma.consultation.count({
      where: { clinicId, consultedAt: { gte: startOfDay } },
    }),
    prisma.invoice.aggregate({
      where: { clinicId, issuedAt: { gte: startOfMonth }, status: "PAID" },
      _sum: { total: true },
    }),
    prisma.user.count({
      where: { clinicId, role: "DOCTOR", isActive: true },
    }),
    prisma.appointment.count({
      where: { clinicId, status: "PENDING", startTime: { gte: now } },
    }),
    prisma.medication.count({
      where: { clinicId, alertLevel: { in: ["LOW", "CRITICAL", "OUT_OF_STOCK"] } },
    }),
  ]);

  return NextResponse.json({
    totalPatients,
    todayConsultations,
    monthlyRevenue: monthlyRevenue._sum.total ?? 0,
    activeDoctors,
    pendingAppointments,
    lowStockCount,
  });
}

// ─── src/lib/sms.ts ────────────────────────────────────────
import twilio from "twilio";

const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

export async function sendSMS(to: string, message: string) {
  try {
    await client.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: to.startsWith("+") ? to : `+237${to}`, // Cameroon prefix
    });
  } catch (err) {
    console.error("SMS error:", err);
  }
}

export async function sendAppointmentReminder(
  patientPhone: string,
  patientName: string,
  doctorName: string,
  dateTime: Date,
  clinicName: string
) {
  const formatted = dateTime.toLocaleString("fr-FR", {
    weekday: "long", day: "numeric", month: "long",
    hour: "2-digit", minute: "2-digit",
  });

  await sendSMS(
    patientPhone,
    `Bonjour ${patientName}, rappel de votre RDV avec ${doctorName} ` +
    `le ${formatted} à ${clinicName}. Répondez STOP pour annuler.`
  );
}

// ─── src/lib/whatsapp.ts ───────────────────────────────────
export async function sendWhatsApp(to: string, message: string) {
  const url = `https://graph.facebook.com/v18.0/${process.env.WHATSAPP_PHONE_ID}/messages`;

  await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: to.replace(/\D/g, ""),
      type: "text",
      text: { body: message },
    }),
  });
}

// ─── src/app/api/stripe/webhook/route.ts ───────────────────
import Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST(req: Request) {
  const body = await req.text();
  const sig = headers().get("stripe-signature")!;

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return new Response("Webhook error", { status: 400 });
  }

  switch (event.type) {
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const status = sub.status === "active" ? "ACTIVE"
        : sub.status === "past_due" ? "PAST_DUE"
        : sub.status === "canceled" ? "CANCELLED"
        : "SUSPENDED";

      await prisma.subscription.updateMany({
        where: { stripeSubscriptionId: sub.id },
        data: {
          status,
          currentPeriodStart: new Date(sub.current_period_start * 1000),
          currentPeriodEnd: new Date(sub.current_period_end * 1000),
        },
      });
      break;
    }
    case "invoice.payment_failed": {
      const inv = event.data.object as Stripe.Invoice;
      await prisma.subscription.updateMany({
        where: { stripeCustomerId: inv.customer as string },
        data: { status: "PAST_DUE" },
      });
      break;
    }
  }

  return new Response("OK");
}

// ─── src/lib/audit.ts ──────────────────────────────────────
import { prisma } from "./prisma";
import { headers } from "next/headers";

interface AuditParams {
  clinicId?: string;
  userId?: string;
  action: string;
  resource: string;
  resourceId?: string;
  details?: Record<string, unknown>;
}

export async function auditLog(params: AuditParams) {
  try {
    const headersList = headers();
    await prisma.auditLog.create({
      data: {
        ...params,
        ipAddress: headersList.get("x-forwarded-for") ?? "unknown",
        userAgent: headersList.get("user-agent") ?? "unknown",
      },
    });
  } catch {
    // Non-blocking — audit failures should not crash the app
  }
}
