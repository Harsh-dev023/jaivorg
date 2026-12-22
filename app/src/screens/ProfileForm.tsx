import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { ApiError, errorMessage } from '../api/client';
import type { User } from '../api/types';
import { ImageInput } from '../components/ImageInput';
import { Banner, Button, Field } from '../components/ui';
import { optionalEmail, phoneSchema, requiredText } from '../lib/validation';
import { space } from '../theme';

function makeSchema(withPassword: boolean) {
  return z.object({
    name: requiredText(),
    email: optionalEmail(),
    phone: phoneSchema(),
    address: requiredText(),
    photo: z.string(),
    tags: z.string(),
    work_description: z.string(),
    work_photo: z.string(),
    password: withPassword ? z.string().min(8, { message: 'validation.password' }) : z.string().optional(),
  });
}

export type ProfileValues = z.infer<ReturnType<typeof makeSchema>>;

/** Shared by Sign up and Edit My Profile. Every field is checked while typing. */
export function ProfileForm({ initial, withPassword, submitLabel, onSubmit }: { initial?: User | null; withPassword: boolean; submitLabel: string; onSubmit: (body: Record<string, unknown>) => Promise<void> }) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, setError: setFieldError, setValue, formState } = useForm<ProfileValues>({
    mode: 'onChange',
    resolver: zodResolver(makeSchema(withPassword)),
    defaultValues: {
      name: initial?.name ?? '',
      email: initial?.email ?? '',
      phone: initial?.phone ?? '',
      address: initial?.address ?? '',
      photo: '',
      tags: (initial?.tags ?? []).join(', '),
      work_description: initial?.work_description ?? '',
      work_photo: '',
      password: '',
    },
  });

  const submit = handleSubmit(async (v) => {
    setError(null);
    const body: Record<string, unknown> = {
      name: v.name.trim(),
      email: v.email.trim() || null,
      phone: v.phone.trim(),
      address: v.address.trim(),
      tags: v.tags.split(',').map((s) => s.trim()).filter(Boolean),
      work_description: v.work_description,
    };
    if (v.photo) body.photo = v.photo;
    if (v.work_photo) body.work_photo = v.work_photo;
    if (withPassword) body.password = v.password;
    try {
      await onSubmit(body);
    } catch (err) {
      if (err instanceof ApiError) {
        Object.entries(err.fieldErrors).forEach(([k, m]) => setFieldError(k as keyof ProfileValues, { message: m }));
      }
      setError(errorMessage(err, t('common.error')));
    }
  });

  const text = (name: keyof ProfileValues, label: string, extra: object = {}) => (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field label={label} value={String(field.value ?? '')} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message && t(fieldState.error.message, { defaultValue: fieldState.error.message })} {...extra} />
      )}
    />
  );

  return (
    <>
      {error && <Banner tone="error" message={error} />}
      {text('name', t('profile.name'), { autoComplete: 'name' })}
      {text('email', t('profile.email'), { keyboardType: 'email-address', autoCapitalize: 'none', autoComplete: 'email' })}
      {text('phone', t('profile.phone'), { keyboardType: 'number-pad', maxLength: 10, autoComplete: 'tel' })}
      {text('address', t('profile.address'), { multiline: true })}
      {withPassword && text('password', t('auth.password'), { secureTextEntry: true, hint: t('auth.passwordHint') })}
      <ImageInput label={t('profile.photo')} value={initial?.photo} purpose="profile" onChange={(key) => setValue('photo', key)} />
      {text('tags', t('profile.tags'), { hint: t('profile.tagsHint') })}
      {text('work_description', t('profile.workDescription'), { multiline: true })}
      <ImageInput label={t('profile.workPhoto')} value={initial?.work_photo} purpose="work" onChange={(key) => setValue('work_photo', key)} />
      <Button big title={submitLabel} onPress={submit} loading={formState.isSubmitting} style={{ marginTop: space.md }} />
    </>
  );
}
