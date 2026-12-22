import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { errorMessage } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Screen } from '../components/Screen';
import { Banner, Button, Field, H1 } from '../components/ui';
import { space } from '../theme';

export function LoginScreen({ navigation, route }: any) {
  const asAdmin = Boolean(route.params?.admin);
  const { t } = useTranslation();
  const { login } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm({ defaultValues: { identifier: '', password: '' } });

  const onSubmit = handleSubmit(async ({ identifier, password }) => {
    setError(null);
    try {
      await login(identifier.trim(), password, asAdmin);
    } catch (err) {
      setError(errorMessage(err, t('common.error')));
    }
  });

  return (
    <Screen title={asAdmin ? t('auth.adminLoginTitle') : t('auth.loginTitle')} showHome={false} maxWidth={480}>
      <H1>{asAdmin ? t('auth.adminLoginTitle') : t('auth.loginTitle')}</H1>
      {error && <Banner tone="error" message={error} />}
      <Controller
        control={control}
        name="identifier"
        rules={{ required: t('common.required') }}
        render={({ field, fieldState }) => (
          <Field label={t('auth.identifier')} value={field.value} onChangeText={field.onChange} autoCapitalize="none" autoComplete="username" keyboardType="email-address" error={fieldState.error?.message} />
        )}
      />
      <Controller
        control={control}
        name="password"
        rules={{ required: t('common.required') }}
        render={({ field, fieldState }) => (
          <Field label={t('auth.password')} value={field.value} onChangeText={field.onChange} secureTextEntry autoComplete="password" onSubmitEditing={() => onSubmit()} error={fieldState.error?.message} />
        )}
      />
      <Button big title={t('auth.loginButton')} onPress={onSubmit} loading={formState.isSubmitting} style={{ marginTop: space.md }} />
      {!asAdmin && <Button variant="ghost" title={t('auth.noAccount')} onPress={() => navigation.replace('Signup')} style={{ marginTop: space.md }} />}
    </Screen>
  );
}
