import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";
import { FormField } from "../../components/ui/FormField";
import { Button } from "../../components/ui/Button";
import { authService } from "../../services/auth.service";
import { useAuthStore } from "../../store/auth.store";
import { getApiErrorMessage } from "../../services/api";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});
type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      const { accessToken, refreshToken, user } = await authService.login(values.email, values.password);
      setSession({ accessToken, refreshToken }, user);
      const redirectTo = (location.state as { from?: string } | null)?.from ?? "/";
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, "Login failed. Please check your credentials."));
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-100 dark:bg-brand-900">
            <LogIn className="size-6 text-brand-600 dark:text-brand-300" aria-hidden />
          </div>
          <h1 className="mt-4 text-xl font-semibold text-dark-900 dark:text-dark-50">Sign in to ProzentServe</h1>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 flex flex-col gap-4" noValidate>
          <FormField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
          <FormField
            label="Password"
            type="password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register("password")}
          />

          {serverError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {serverError}
            </p>
          )}

          <Button type="submit" loading={isSubmitting} className="w-full mt-2">
            Sign in
          </Button>

          <Link to="/forgot-password" className="text-center text-sm text-brand-600 hover:underline dark:text-brand-400">
            Forgot your password?
          </Link>
        </form>
      </div>
    </div>
  );
}
