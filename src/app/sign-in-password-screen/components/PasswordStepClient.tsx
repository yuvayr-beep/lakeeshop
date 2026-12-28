'use client';
import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { Plus, Eye, EyeOff, Phone, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import AuthCard from '@/components/auth/AuthCard';
import CircularNextButton from '@/components/auth/CircularNextButton';
import { passwordSchema, type PasswordFormData } from '@/lib/validators';
import { signIn, saveAuthTokens } from '@/services/auth.service';
import { extractRefreshedTokens } from '@/lib/serviceHealth';
import { useAppDispatch } from '@/redux/hooks';
import { setCredentials } from '@/redux/slices/authSlice';
import { clearProfile, fetchUserProfile } from '@/redux/slices/userSlice';
import { clearNavigationMenuCache } from '@/hooks/useNavigationMenu';

export default function PasswordStepClient() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      router.replace('/admin/dashboard/operations');
      return;
    }
    setCheckingAuth(false);

    const stored = sessionStorage.getItem('auth_phone');
    if (!stored) {
      router.replace('/');
    } else {
      setPhone(stored);
    }
    const isRemembered = localStorage.getItem('remember_me') === 'true';
    setRememberMe(isRemembered);

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'accessToken' && e.newValue) {
        router.replace('/admin/dashboard/operations');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [router]);

  const {
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<PasswordFormData>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '' },
  });

  const password = watch('password');

  const onSubmit = async (data: PasswordFormData) => {
    setLoading(true);
    try {
      const response = await signIn({ phone, password: data.password });
      const parsedTokens = extractRefreshedTokens(response);
      if (!parsedTokens?.accessToken) {
        throw new Error('Authentication service did not return a valid access token.');
      }
      saveAuthTokens(response);
      // Save phone for profile fetch and sync Redux auth state
      localStorage.setItem('userPhone', phone);
      if (rememberMe) {
        localStorage.setItem('remembered_phone', phone);
        localStorage.setItem('remember_me', 'true');
      } else {
        localStorage.removeItem('remembered_phone');
        localStorage.setItem('remember_me', 'false');
      }
      clearNavigationMenuCache();
      dispatch(clearProfile());
      dispatch(setCredentials({ token: parsedTokens.accessToken, phoneNumber: phone }));
      dispatch(fetchUserProfile(phone));
      toast.success('Successfully Logged In', {
        description: 'Welcome back to Lakeeshop Erp',
      });
      sessionStorage.removeItem('auth_phone');
      router.push('/admin/dashboard/operations');
    } catch (err: unknown) {
      const errorMessage =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Invalid credentials. Please try again.';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleDifferentNumber = () => {
    sessionStorage.removeItem('auth_phone');
    localStorage.removeItem('remembered_phone');
    router.push('/');
  };

  if (checkingAuth) {
    return null;
  }

  return (
    <AuthCard
      heading="Sign in"
      subheading="Enter your credentials to access the dashboard"
      footer={
        phone ? (
          <div className="flex items-center justify-between gap-2 flex-wrap px-3.5 py-2.5 rounded-xl bg-white/85 backdrop-blur-md border border-white/70 shadow-sm">
            <div className="flex items-center gap-2 min-w-0">
              <Phone size={13} className="text-gray-500 flex-shrink-0" />
              <span className="text-xs font-semibold text-gray-800 tracking-wide truncate">
                {phone}
              </span>
            </div>
            <button
              type="button"
              onClick={handleDifferentNumber}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline transition-colors cursor-pointer flex-shrink-0"
            >
              <ArrowLeft size={12} />
              <span>Sign in with different number</span>
            </button>
          </div>
        ) : null
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* Input row */}
        <div className="flex items-center gap-2 pb-3 border-b border-gray-100">
          <span className="text-gray-400 text-base select-none">~</span>
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="password"
            value={password}
            onChange={(e) => setValue('password', e.target.value, { shouldValidate: true })}
            autoFocus
            className="flex-1 text-sm text-black bg-transparent outline-none placeholder:text-gray-400"
            style={{ fontFamily: "'Caveat', cursive", fontSize: '1rem' }}
          />
          <button
            type="button"
            onClick={() => setShowPassword((p) => !p)}
            className="text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        </div>

        {errors.password && (
          <motion.p
            className="text-xs text-red-500 mt-1"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {errors.password.message}
          </motion.p>
        )}

        {/* Bottom row */}
        <motion.div
          className="flex items-center gap-3 mt-3"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3, duration: 0.4 }}
        >
          {/* Plus icon */}
          <button
            type="button"
            className="text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0"
            aria-label="More options"
          >
            <Plus size={16} />
          </button>

          {/* Remember me */}
          <label className="flex items-center gap-1.5 cursor-pointer flex-shrink-0">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-gray-300 accent-blue-600 cursor-pointer"
            />
            <span className="text-xs text-gray-500 select-none">Remember me</span>
          </label>

          {/* Forgot password */}
          <button
            type="button"
            onClick={() => router.push('/forgot-password')}
            className="text-xs text-blue-600 hover:text-blue-700 transition-colors ml-auto"
          >
            Forgot password?
          </button>

          {/* Submit button */}
          <CircularNextButton
            type="submit"
            disabled={password.length < 1}
            loading={loading}
          />
        </motion.div>
      </form>
    </AuthCard>
  );
}