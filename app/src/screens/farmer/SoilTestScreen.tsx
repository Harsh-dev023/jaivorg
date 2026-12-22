import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ApiError, errorMessage } from '../../api/client';
import { useAddSoilTest, useSoilTests } from '../../api/hooks';
import { DateField, toISODate } from '../../components/DateField';
import { Screen } from '../../components/Screen';
import { Banner, Button, Card, Empty, Field, H2, Loading } from '../../components/ui';
import { formatDate } from '../../i18n';
import { cleanNumber } from '../../lib/validation';
import { TableRow } from './OverviewScreen';

type Values = { tested_on: string; ph: string; moisture: string; npk: string; phosphate: string; organic_carbon: string };

export function SoilTestScreen({ route }: any) {
  const forestId: number = route.params.forestId;
  const { t } = useTranslation();
  const list = useSoilTests(forestId);
  const add = useAddSoilTest(forestId);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, reset, setError: setFieldError, formState } = useForm<Values>({
    mode: 'onChange',
    defaultValues: { tested_on: toISODate(new Date()), ph: '', moisture: '', npk: '', phosphate: '', organic_carbon: '' },
  });

  const range = (min: number, max: number, required = false) => (v: string) => {
    if (!v) return required ? t('common.required') : true;
    const n = Number(v);
    if (Number.isNaN(n)) return t('validation.number');
    if (n < min) return t('validation.min', { min });
    if (n > max) return t('validation.max', { max });
    return true;
  };

  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      await add.mutateAsync({
        tested_on: v.tested_on,
        ph: v.ph,
        moisture: v.moisture || null,
        npk: v.npk,
        phosphate: v.phosphate || null,
        organic_carbon: v.organic_carbon || null,
      } as any);
      reset({ tested_on: toISODate(new Date()), ph: '', moisture: '', npk: '', phosphate: '', organic_carbon: '' });
    } catch (err) {
      if (err instanceof ApiError) Object.entries(err.fieldErrors).forEach(([k, m]) => setFieldError(k as keyof Values, { message: m }));
      setError(errorMessage(err, t('common.offline')));
    }
  });

  const num = (name: keyof Values, label: string, rule: (v: string) => true | string) => (
    <Controller control={control} name={name} rules={{ validate: rule }} render={({ field, fieldState }) => (
      <Field label={label} keyboardType="decimal-pad" value={field.value} onChangeText={(x) => field.onChange(cleanNumber(x))} error={fieldState.error?.message} />
    )} />
  );

  return (
    <Screen title={t('soil.title')}>
      <Card>
        <H2>{t('soil.title')}</H2>
        {error && <Banner tone="error" message={error} />}
        <Controller control={control} name="tested_on" render={({ field }) => <DateField label={t('soil.date')} value={field.value} onChange={field.onChange} maximumDate={new Date()} />} />
        {num('ph', t('soil.ph'), range(0, 14, true))}
        {num('moisture', t('soil.moisture'), range(0, 100))}
        <Controller control={control} name="npk" render={({ field }) => <Field label={t('soil.npk')} placeholder="10-26-26" value={field.value} onChangeText={field.onChange} />} />
        {num('phosphate', t('soil.phosphate'), range(0, 100000))}
        {num('organic_carbon', t('soil.organicCarbon'), range(0, 100))}
        <Button big title={t('soil.addResult')} icon="add" onPress={submit} loading={formState.isSubmitting} />
      </Card>

      <H2>{t('soil.results')}</H2>
      {list.isLoading ? <Loading /> : !list.data?.length ? <Empty message={t('common.noResults')} /> : (
        <ScrollView horizontal>
          <Card style={{ padding: 0, minWidth: 560 }}>
            <TableRow header cells={[t('soil.date'), t('soil.phShort'), t('soil.moistureShort'), t('soil.npk'), t('soil.phosphate'), t('soil.ocShort')]} widths={[1.4, 0.7, 1, 1.1, 1, 0.8]} />
            {list.data.map((r) => (
              <TableRow key={r.id} widths={[1.4, 0.7, 1, 1.1, 1, 0.8]} cells={[formatDate(r.tested_on), r.ph, r.moisture ?? '—', r.npk || '—', r.phosphate ?? '—', r.organic_carbon ?? '—']} />
            ))}
          </Card>
        </ScrollView>
      )}
    </Screen>
  );
}
