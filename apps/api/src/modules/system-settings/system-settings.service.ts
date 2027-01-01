import { type Types } from "mongoose";
import { SystemSetting, type SystemSettingCategory } from "@ruangku/db";
import { AppError } from "../../utils/envelope.js";
import { auditLogger } from "../../services/audit.service.js";
import {
  systemSettingBrandingSchema,
  systemSettingLocaleSchema,
  systemSettingEmailTemplatesSchema,
  systemSettingFeatureFlagsSchema,
} from "@ruangku/validation/admin";

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
  requestId: string;
}

// Nilai bawaan yang dikembalikan ketika kategori belum pernah disimpan.
const DEFAULTS: Record<SystemSettingCategory, Record<string, unknown>> = {
  branding: {
    platformName: "Ruangku",
    supportEmail: "dukungan@ruangku.id",
    logoUrl: null,
  },
  locale: {
    defaultLocale: "id-ID",
    defaultCurrency: "IDR",
  },
  email_templates: { templates: [] },
  feature_flags: {
    flags: {
      googleSignIn: true,
      selfServiceSignup: true,
      schoolDirectCreate: true,
    },
  },
};

// Validator per kategori — dicocokkan di updateCategory agar body request wajib
// sesuai dengan skema kategorinya sebelum disimpan ke MongoDB.
const VALIDATORS = {
  branding: systemSettingBrandingSchema,
  locale: systemSettingLocaleSchema,
  email_templates: systemSettingEmailTemplatesSchema,
  feature_flags: systemSettingFeatureFlagsSchema,
} as const;

export async function listAllSettings(): Promise<
  Record<SystemSettingCategory, Record<string, unknown>>
> {
  const docs = await SystemSetting.find({});
  const result = { ...DEFAULTS } as Record<SystemSettingCategory, Record<string, unknown>>;
  for (const d of docs) {
    result[d.category] = { ...DEFAULTS[d.category], ...(d.value as Record<string, unknown>) };
  }
  return result;
}

export async function getCategory(
  category: SystemSettingCategory,
): Promise<Record<string, unknown>> {
  const doc = await SystemSetting.findOne({ category });
  if (!doc) return DEFAULTS[category];
  return { ...DEFAULTS[category], ...(doc.value as Record<string, unknown>) };
}

export async function updateCategory(
  category: SystemSettingCategory,
  value: unknown,
  actor: { userId: Types.ObjectId; meta: RequestMeta },
) {
  const validator = VALIDATORS[category];
  const parsed = validator.safeParse(value);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Payload pengaturan tidak valid.",
      400,
      parsed.error.flatten(),
    );
  }

  const before = await SystemSetting.findOne({ category });
  const beforeValue = before?.value ?? DEFAULTS[category];

  const doc = await SystemSetting.findOneAndUpdate(
    { category },
    {
      $set: { value: parsed.data, updatedBy: actor.userId },
      $setOnInsert: { category, createdBy: actor.userId },
    },
    { upsert: true, returnDocument: "after" },
  );

  await auditLogger.log(
    {
      schoolId: null,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "system_setting.update",
      resource: "system_setting",
      resourceId: doc!._id,
      before: beforeValue,
      after: doc!.value,
      metadata: { category },
    },
    actor.meta,
  );

  return { ...DEFAULTS[category], ...(doc!.value as Record<string, unknown>) };
}
