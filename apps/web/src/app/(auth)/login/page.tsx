'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { authService } from '@/services/auth.service';
import { useAuthStore } from '@/hooks/use-auth';

const loginSchema = z.object({
  uid: z.string().min(1, 'User ID wajib diisi'),
  password: z.string().min(1, 'Password wajib diisi'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [apiError, setApiError] = useState<string | null>(null);
  const uidRef = useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    uidRef.current?.focus();
  }, []);

  const onSubmit = async (data: LoginFormValues) => {
    setApiError(null);
    try {
      const response = await authService.login(data);
      setAuth({
        user: response.user,
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
      });
      router.push('/pos');
    } catch (err: any) {
      const message =
        typeof err.message === 'string'
          ? err.message
          : Array.isArray(err.message)
            ? err.message.join(', ')
            : 'Login gagal';
      setApiError(message);
    }
  };

  const { ref: uidRegRef, ...uidRegRest } = register('uid');

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">POS GROSIR 6.0</CardTitle>
        <p className="text-sm text-muted-foreground">Selling Management System</p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="uid">User ID</Label>
            <Input
              id="uid"
              autoComplete="username"
              ref={(e) => {
                uidRegRef(e);
                (uidRef as any).current = e;
              }}
              {...uidRegRest}
            />
            {errors.uid && (
              <p className="text-sm text-destructive">{errors.uid.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              {...register('password')}
            />
            {errors.password && (
              <p className="text-sm text-destructive">{errors.password.message}</p>
            )}
          </div>
          {apiError && (
            <p className="text-sm text-destructive text-center">{apiError}</p>
          )}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Memproses...' : 'Masuk'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
