import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { PortalLayout } from "../../layouts/PortalLayout";
import { FormField } from "../../components/ui/FormField";
import { Button } from "../../components/ui/Button";
import { useToast } from "../../components/ui/Toast";
import { getApiErrorMessage } from "../../services/api";
import { portalAuthService } from "../../services/portalAuth.service";
import { usePortalAuthStore } from "../../store/portalAuth.store";

const profileSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  phone: z.string().optional(),
});
type ProfileValues = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[A-Z]/, "Must contain an uppercase letter")
      .regex(/[0-9]/, "Must contain a number"),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });
type PasswordValues = z.infer<typeof passwordSchema>;

/**
 * PRD gap-fix (§25/§26 "Profile" screen) — the customer-portal counterpart
 * to admin/ProfilePage.tsx. Same two-forms layout; the only functional
 * difference is which service/store it talks to (customerAuth.service.ts /
 * portalAuth.store.ts) — see that page's doc comment for the full gap
 * context and the tokenVersion-reissue reasoning for change-password.
 */
export function PortalProfilePage() {
  const user = usePortalAuthStore((s) => s.user);
  const setUser = usePortalAuthStore((s) => s.setUser);
  const setTokens = usePortalAuthStore((s) => s.setTokens);
  const toast = useToast();
  const [profileError, setProfileError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    values: { firstName: user?.firstName ?? "", lastName: user?.lastName ?? "", phone: user?.phone ?? "" },
  });

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const onSaveProfile = async (values: ProfileValues) => {
    setProfileError(null);
    try {
      const updated = await portalAuthService.updateProfile(values);
      setUser(updated);
      toast.show("success", "Profile updated.");
    } catch (err) {
      setProfileError(getApiErrorMessage(err, "Could not update your profile."));
    }
  };

  const onChangePassword = async (values: PasswordValues) => {
    setPasswordError(null);
    try {
      const result = await portalAuthService.changePassword(values.currentPassword, values.newPassword);
      setTokens(result.accessToken, result.refreshToken);
      passwordForm.reset();
      toast.show("success", "Password changed.");
    } catch (err) {
      setPasswordError(getApiErrorMessage(err, "Could not change your password."));
    }
  };

  return (
    <PortalLayout title="My Profile" subtitle="Update your name, phone number, and password">
      <div className="mx-auto flex max-w-lg flex-col gap-6">
        <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Profile details</h2>
          <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="mt-4 flex flex-col gap-4" noValidate>
            <FormField label="First name" error={profileForm.formState.errors.firstName?.message} {...profileForm.register("firstName")} />
            <FormField label="Last name" error={profileForm.formState.errors.lastName?.message} {...profileForm.register("lastName")} />
            <FormField label="Phone" error={profileForm.formState.errors.phone?.message} {...profileForm.register("phone")} />
            <FormField label="Email" value={user?.email ?? ""} disabled hint="Contact your administrator to change your email." />
            {profileError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {profileError}
              </p>
            )}
            <Button type="submit" loading={profileForm.formState.isSubmitting} className="self-start">
              Save changes
            </Button>
          </form>
        </section>

        <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Change password</h2>
          <form onSubmit={passwordForm.handleSubmit(onChangePassword)} className="mt-4 flex flex-col gap-4" noValidate>
            <FormField
              label="Current password"
              type="password"
              autoComplete="current-password"
              error={passwordForm.formState.errors.currentPassword?.message}
              {...passwordForm.register("currentPassword")}
            />
            <FormField
              label="New password"
              type="password"
              autoComplete="new-password"
              error={passwordForm.formState.errors.newPassword?.message}
              {...passwordForm.register("newPassword")}
            />
            <FormField
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              error={passwordForm.formState.errors.confirmPassword?.message}
              {...passwordForm.register("confirmPassword")}
            />
            {passwordError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {passwordError}
              </p>
            )}
            <Button type="submit" loading={passwordForm.formState.isSubmitting} className="self-start">
              Change password
            </Button>
          </form>
        </section>
      </div>
    </PortalLayout>
  );
}
