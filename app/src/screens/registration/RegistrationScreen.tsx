import { useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ApiError, api, errorMessage } from '../../api/client';
import type { FoodForest } from '../../api/types';
import { DateField } from '../../components/DateField';
import { ForestMap } from '../../components/ForestMap';
import { ImageInput } from '../../components/ImageInput';
import { PagerFooter, Screen } from '../../components/Screen';
import { Banner, Body, Button, Card, Checkbox, ChipSelect, Field, H2, KeyValue, Label, MultiChipSelect, Row } from '../../components/ui';
import { choiceLabel, formatDate, formatNumber } from '../../i18n';
import { ensureSynced, getDraft, LocalDraft, putDraft, removeDraft, saveDraft } from '../../lib/drafts';
import { ChoiceField, options } from '../../lib/choices';
import { syncStore } from '../../lib/store';
import { cleanNumber } from '../../lib/validation';
import { colors, space } from '../../theme';
import { EMPTY, expenditurePerPit, FormValues, fromForm, missingOnStep, STEPS, stepOfField, toForm } from './form';
import { hasPlantErrors, PlantsEditor } from './PlantsEditor';

const NUMERIC_RULES: Partial<Record<keyof FormValues, { min?: number; max?: number; positive?: boolean; negative?: boolean }>> = {
  plot_area_cents: { positive: true, max: 1_000_000 },
  daily_water_usage_litres: { min: 0, max: 10_000_000 },
  total_expenditure: { min: 0 },
  min_temperature_c: { min: -10, max: 60, negative: true },
  max_temperature_c: { min: -10, max: 60, negative: true },
  humidity_percent: { min: 0, max: 100 },
  max_wind_speed_kmph: { min: 0, max: 500 },
  annual_rainfall_cm: { min: 0, max: 20000 },
  elevation_feet: { min: -1000, max: 30000, negative: true },
};

/**
 * Food Forest Registration (7 pages) and Update Food Forest. Every change is written to the phone
 * straight away and synced to the server in the background (see lib/drafts.ts).
 */
export function RegistrationScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const mode: LocalDraft['mode'] = route.params?.mode === 'edit' ? 'edit' : 'register';
  const forestId: number | undefined = route.params?.forestId;
  const [localId] = useState<string>(() => route.params?.localId ?? (forestId ? `${mode}-${forestId}` : `new-${Date.now()}`));
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(0);
  const [existingStep, setExistingStep] = useState<number | null>(null);
  const [code, setCode] = useState<string | undefined>();
  const [banner, setBanner] = useState<{ tone: 'error' | 'success' | 'info'; message: string } | null>(null);
  const [showPlantErrors, setShowPlantErrors] = useState(false);
  const [token, setToken] = useState('');
  const [tokenState, setTokenState] = useState<{ valid: boolean; detail: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const online = syncStore.use((s) => s.online);
  const syncing = syncStore.use((s) => s.syncingDrafts);

  const { control, watch, reset, getValues, setValue, setError, clearErrors, formState } = useForm<FormValues>({ defaultValues: EMPTY, mode: 'onChange' });
  const values = watch();
  const stepRef = useRef(step);
  stepRef.current = step;

  // ---------------------------------------------------------------- load
  useEffect(() => {
    (async () => {
      let d = await getDraft(localId);
      if (forestId && (!d || (!d.dirty && mode === 'edit'))) {
        try {
          const f = await api.get<FoodForest>(`/api/forests/${forestId}/`);
          d = { localId, serverId: f.id, code: f.code, data: fromForm(toForm(f)), step: mode === 'edit' ? 0 : Math.max(0, f.draft_step - 1), dirty: false, updatedAt: Date.now(), mode };
          await putDraft(d);
        } catch (err) {
          if (!d) setBanner({ tone: 'error', message: errorMessage(err, t('common.offline')) });
        }
      }
      if (!d) d = await saveDraft(localId, {}, 0, mode); // new: created on the server as soon as there is signal
      reset(toForm(d.data));
      setStep(Math.min(d.step ?? 0, STEPS.length - 1));
      setCode(d.code);
      setReady(true);
    })();
  }, [localId, forestId, mode, reset, t]);

  // ---------------------------------------------------------------- auto-save
  const persist = useCallback(
    (s = stepRef.current) => {
      void saveDraft(localId, fromForm(getValues()), s, mode);
    },
    [getValues, localId, mode],
  );
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const sub = watch(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => persist(), 600);
    });
    return () => {
      sub.unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [ready, watch, persist]);

  // show the server-issued ID and any server-side field errors once a sync finishes
  useEffect(() => {
    if (syncing || !ready) return;
    getDraft(localId).then((d) => {
      if (!d) return;
      if (d.code) setCode(d.code);
      if (d.errors) Object.entries(d.errors).forEach(([k, m]) => setError(k as keyof FormValues, { message: m }));
    });
  }, [syncing, ready, localId, setError]);

  // ---------------------------------------------------------------- navigation
  const goTo = (next: number) => {
    persist(next);
    setStep(next);
    setBanner(null);
  };

  const validateStep = () => {
    const key = STEPS[step].key;
    const v = getValues();
    const missing = missingOnStep(key, v);
    missing.forEach((f) => setError(f, { message: f === 'latitude' ? t('validation.location') : t('common.required') }));
    if (['big', 'medium', 'small', 'nurse'].includes(key) && hasPlantErrors(v.plants, key as any, false, t)) {
      setShowPlantErrors(true);
      return false;
    }
    return missing.length === 0 && Object.keys(formState.errors).filter((k) => k !== 'root').length === 0;
  };

  const next = () => {
    if (mode === 'register' && !validateStep()) return;
    setShowPlantErrors(false);
    goTo(Math.min(step + 1, STEPS.length - 1));
  };

  // ---------------------------------------------------------------- location
  const useMyLocation = async () => {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('permission');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setValue('latitude', pos.coords.latitude.toFixed(6), { shouldValidate: true, shouldDirty: true });
      setValue('longitude', pos.coords.longitude.toFixed(6), { shouldValidate: true, shouldDirty: true });
      clearErrors('latitude');
      if (Platform.OS !== 'web') {
        try {
          const [place] = await Location.reverseGeocodeAsync(pos.coords);
          const town = place?.city || place?.subregion || place?.district || place?.region;
          if (town && !getValues('location')) setValue('location', town, { shouldDirty: true });
          if (!getValues('plot_address') && place) {
            setValue('plot_address', [place.name, place.street, place.district, place.city, place.region].filter(Boolean).join(', '), { shouldDirty: true });
          }
        } catch {}
      }
    } catch {
      setBanner({ tone: 'error', message: t('validation.location') });
    } finally {
      setLocating(false);
    }
  };

  // ---------------------------------------------------------------- submit / finish
  const showServerErrors = (errors: Record<string, string>) => {
    const fields = Object.keys(errors);
    fields.forEach((f) => setError(f as keyof FormValues, { message: errors[f] }));
    if (fields.length) setStep(stepOfField(fields[0]));
  };

  const checkToken = async () => {
    if (!token.trim() || !online) return;
    try {
      setTokenState(await api.post('/api/auth/registration-tokens/check/', { code: token.trim() }));
    } catch {}
  };

  const submit = async () => {
    if (!online) return setBanner({ tone: 'error', message: t('registration.submitOffline') });
    setSubmitting(true);
    setBanner(null);
    try {
      persist();
      const d = await ensureSynced(localId);
      if (!d?.serverId) throw new Error(t('common.offline'));
      if (d.errors && Object.keys(d.errors).length) {
        showServerErrors(d.errors);
        throw new Error(t('registration.missing', { fields: Object.keys(d.errors).join(', ') }));
      }
      const res = await api.post<FoodForest>(`/api/forests/${d.serverId}/submit/`, { registration_token: token.trim() });
      await removeDraft(localId);
      qc.invalidateQueries({ queryKey: ['forests'] });
      const message = t('registration.submitted', { code: res.code });
      Platform.OS === 'web' ? globalThis.alert?.(message) : Alert.alert('Jaivorg', message);
      navigation.replace('Overview', { forestId: res.id });
    } catch (err) {
      if (err instanceof ApiError && err.data?.missing_fields) {
        const missing: string[] = err.data.missing_fields;
        missing.forEach((f) => setError(f as keyof FormValues, { message: t('common.required') }));
        setStep(stepOfField(missing[0]));
        setBanner({ tone: 'error', message: t('registration.missing', { fields: missing.map(fieldLabel(t)).join(', ') }) });
      } else {
        setBanner({ tone: 'error', message: err instanceof Error && !(err instanceof ApiError) ? err.message : errorMessage(err, t('common.error')) });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const finishEdit = async () => {
    setSubmitting(true);
    try {
      persist();
      const d = await ensureSynced(localId);
      if (d?.errors && Object.keys(d.errors).length) {
        showServerErrors(d.errors);
        return setBanner({ tone: 'error', message: t('registration.missing', { fields: Object.keys(d.errors).map(fieldLabel(t)).join(', ') }) });
      }
      if (d?.dirty) {
        setBanner({ tone: 'info', message: t('common.offline') });
        return;
      }
      await removeDraft(localId);
      qc.invalidateQueries({ queryKey: ['forests'] });
      navigation.goBack();
    } finally {
      setSubmitting(false);
    }
  };

  // ---------------------------------------------------------------- render helpers
  const errorOf = (name: keyof FormValues) => {
    const e = (formState.errors as any)[name];
    return e?.message as string | undefined;
  };

  const numberField = (name: keyof FormValues, label: string, extra: { hint?: string } = {}) => {
    const rule = NUMERIC_RULES[name] ?? {};
    return (
      <Controller
        control={control}
        name={name}
        rules={{
          validate: (v: any) => {
            if (v === '' || v === undefined) return true;
            const n = Number(v);
            if (Number.isNaN(n)) return t('validation.number');
            if (rule.positive && n <= 0) return t('validation.positive');
            if (rule.min !== undefined && n < rule.min) return rule.min === 0 ? t('validation.nonNegative') : t('validation.min', { min: rule.min });
            if (rule.max !== undefined && n > rule.max) return t('validation.max', { max: rule.max });
            if (name === 'max_temperature_c' && getValues('min_temperature_c') !== '' && n < Number(getValues('min_temperature_c'))) return t('validation.tempOrder');
            return true;
          },
        }}
        render={({ field }) => (
          <Field
            label={label}
            keyboardType={rule.negative ? 'numbers-and-punctuation' : 'decimal-pad'}
            value={String(field.value ?? '')}
            onChangeText={(text) => field.onChange(cleanNumber(text, rule.negative))}
            error={errorOf(name)}
            hint={extra.hint}
          />
        )}
      />
    );
  };

  const choice = (name: ChoiceField & keyof FormValues, label: string) => (
    <Controller control={control} name={name} render={({ field }) => <ChipSelect label={label} options={options(name)} value={field.value as string} onChange={(v) => { field.onChange(v); clearErrors(name); }} error={errorOf(name)} />} />
  );

  const check = (name: 'uses_water_filter' | 'water_logging_area' | 'fire_prone_area', label: string) => (
    <Controller control={control} name={name} render={({ field }) => <Checkbox label={label} value={!!field.value} onChange={field.onChange} />} />
  );

  // ---------------------------------------------------------------- pages
  const key = STEPS[step].key;
  const title = mode === 'edit' ? t('registration.editTitle') : t('registration.title');
  const lat = Number(values.latitude);
  const lng = Number(values.longitude);

  if (!ready) return <Screen title={title}><Body muted>{t('common.loading')}</Body></Screen>;

  if (existingStep !== null) {
    const tier = (['big', 'medium', 'small'] as const)[existingStep];
    return (
      <Screen
        title={t('registration.addExistingPlants')}
        showSync
        footer={
          <PagerFooter
            page={existingStep + 1}
            total={3}
            label={`Page 3.${existingStep + 1} of 3.3`}
            onBack={() => setExistingStep(existingStep === 0 ? null : existingStep - 1)}
            onNext={() => {
              if (hasPlantErrors(values.plants, tier, true, t)) return setShowPlantErrors(true);
              setShowPlantErrors(false);
              existingStep === 2 ? setExistingStep(null) : setExistingStep(existingStep + 1);
            }}
          />
        }
      >
        <Controller control={control} name="plants" render={({ field }) => <PlantsEditor tier={tier} existing plants={field.value} onChange={field.onChange} showErrors={showPlantErrors} />} />
      </Screen>
    );
  }

  const pageLabel = key === 'review' ? t('registration.review') : undefined;
  return (
    <Screen
      title={title}
      showSync
      footer={
        <PagerFooter
          page={STEPS[step].page}
          total={7}
          label={pageLabel}
          onBack={step > 0 ? () => goTo(step - 1) : undefined}
          onNext={key !== 'review' ? next : undefined}
        />
      }
    >
      {banner && <Banner tone={banner.tone} message={banner.message} />}

      {key === 'p1' && (
        <>
          <Label>{t('registration.forestId')}</Label>
          <View style={{ backgroundColor: colors.mint, borderRadius: 8, padding: space.md, marginBottom: space.md }}>
            <Body style={{ fontWeight: '700' }}>{code ?? t('registration.autoGenerated')}</Body>
          </View>
          <Controller control={control} name="plot_address" render={({ field }) => <Field label={t('registration.plotAddress')} value={field.value} onChangeText={(v) => { field.onChange(v); v && clearErrors('plot_address'); }} multiline error={errorOf('plot_address')} />} />
          <Button title={t('registration.useMyLocation')} icon="location" variant="secondary" onPress={useMyLocation} loading={locating} style={{ marginBottom: space.sm }} />
          {errorOf('latitude') && <Banner tone="error" message={errorOf('latitude')!} />}
          {values.latitude && values.longitude ? (
            <>
              <Body muted>{t('registration.locationPinned', { lat: values.latitude, lng: values.longitude })}</Body>
              {!Number.isNaN(lat) && <ForestMap points={[{ id: 'plot', latitude: lat, longitude: lng, title: values.location }]} height={180} />}
            </>
          ) : null}
          <Controller control={control} name="location" render={({ field }) => <Field label={t('registration.locationName')} placeholder={t('nearby.locationPlaceholder')} value={field.value} onChangeText={field.onChange} />} />
          {numberField('plot_area_cents', t('registration.plotArea'))}
          <Controller control={control} name="starting_date" render={({ field }) => <DateField label={t('registration.startingDate')} value={field.value} onChange={(v) => { field.onChange(v); clearErrors('starting_date'); }} error={errorOf('starting_date')} />} />
          {choice('land_type', t('registration.landType'))}
          {choice('slope_details', t('registration.slopeDetails'))}
        </>
      )}

      {key === 'p2' && (
        <>
          {choice('present_stage', t('registration.presentStage'))}
          {choice('water_source', t('registration.waterSource'))}
          {choice('irrigation_method', t('registration.irrigationMethod'))}
          {numberField('daily_water_usage_litres', t('registration.dailyWaterUsage'))}
          {choice('soil_type', t('registration.soilType'))}
          {choice('wind_condition', t('registration.windCondition'))}
        </>
      )}

      {key === 'p3' && (
        <>
          <Controller
            control={control}
            name="boundary_protection"
            render={({ field }) => (
              <MultiChipSelect label={t('registration.boundaryProtection')} hint={t('registration.multipleAllowed')} options={options('boundary_protection')} value={field.value} exclusive="no_fencing" onChange={(v) => { field.onChange(v); clearErrors('boundary_protection'); }} error={errorOf('boundary_protection')} />
            )}
          />
          {choice('compost_vendor', t('registration.compostVendor'))}
          {numberField('total_expenditure', t('registration.totalExpenditure'))}
          <Card style={{ backgroundColor: colors.mint }}>
            <Label>{t('registration.expenditurePerPit')}</Label>
            <H2>{expenditurePerPit(values) ? `₹ ${formatNumber(expenditurePerPit(values), 2)}` : '—'}</H2>
            <Body muted>{t('registration.expenditurePerPitHint')}</Body>
          </Card>
          {choice('food_forest_type', t('registration.forestType'))}
          <Controller control={control} name="addons" render={({ field }) => <MultiChipSelect label={t('registration.addons')} options={options('addons')} value={field.value} onChange={field.onChange} />} />
        </>
      )}

      {key === 'climate' && (
        <>
          <H2>{t('registration.climatePage')}</H2>
          {numberField('min_temperature_c', t('registration.minTemp'))}
          {numberField('max_temperature_c', t('registration.maxTemp'))}
          {numberField('humidity_percent', t('registration.humidity'))}
          {numberField('max_wind_speed_kmph', t('registration.maxWind'))}
          {numberField('annual_rainfall_cm', t('registration.rainfall'))}
          {numberField('elevation_feet', t('registration.elevation'))}
          {check('uses_water_filter', t('registration.waterFilter'))}
          {check('water_logging_area', t('registration.waterLogging'))}
          {check('fire_prone_area', t('registration.fireProne'))}
          <View style={{ height: space.md }} />
          <ImageInput label={t('registration.fieldSketch')} value={values.field_sketch?.startsWith('http') ? values.field_sketch : null} purpose="field_sketch" onChange={(key) => setValue('field_sketch', key, { shouldDirty: true })} />
          <Button title={t('registration.addExistingPlants')} icon="leaf-outline" variant="light" onPress={() => setExistingStep(0)} />
          {values.plants.some((p) => p.is_existing) && (
            <Body muted style={{ marginTop: space.sm }}>{t('registration.plantsTotal', { count: values.plants.filter((p) => p.is_existing).reduce((s, p) => s + (Number(p.count) || 0), 0) })}</Body>
          )}
        </>
      )}

      {(['big', 'medium', 'small', 'nurse'] as const).includes(key as any) && (
        <Controller control={control} name="plants" render={({ field }) => <PlantsEditor tier={key as any} existing={false} plants={field.value} onChange={field.onChange} showErrors={showPlantErrors} />} />
      )}

      {key === 'review' && (
        <>
          <Body muted style={{ marginBottom: space.md }}>{t('registration.reviewHint')}</Body>
          <ReviewSection title={t('common.pageOf', { page: 1, total: 7 })} onPress={() => goTo(0)}>
            <KeyValue label={t('registration.forestId')} value={code ?? '—'} />
            <KeyValue label={t('registration.plotAddress')} value={values.plot_address || '—'} />
            <KeyValue label={t('registration.plotArea')} value={values.plot_area_cents || '—'} />
            <KeyValue label={t('registration.startingDate')} value={formatDate(values.starting_date)} />
            <KeyValue label={t('registration.landType')} value={choiceLabel('land_type', values.land_type)} />
            <KeyValue label={t('registration.slopeDetails')} value={choiceLabel('slope_details', values.slope_details)} />
          </ReviewSection>
          <ReviewSection title={t('common.pageOf', { page: 2, total: 7 })} onPress={() => goTo(1)}>
            <KeyValue label={t('registration.presentStage')} value={choiceLabel('present_stage', values.present_stage)} />
            <KeyValue label={t('registration.waterSource')} value={choiceLabel('water_source', values.water_source)} />
            <KeyValue label={t('registration.irrigationMethod')} value={choiceLabel('irrigation_method', values.irrigation_method)} />
            <KeyValue label={t('registration.dailyWaterUsage')} value={values.daily_water_usage_litres || '—'} />
            <KeyValue label={t('registration.soilType')} value={choiceLabel('soil_type', values.soil_type)} />
            <KeyValue label={t('registration.windCondition')} value={choiceLabel('wind_condition', values.wind_condition)} />
          </ReviewSection>
          <ReviewSection title={t('common.pageOf', { page: 3, total: 7 })} onPress={() => goTo(2)}>
            <KeyValue label={t('registration.boundaryProtection')} value={values.boundary_protection.map((v) => choiceLabel('boundary_protection', v)).join(', ') || '—'} />
            <KeyValue label={t('registration.compostVendor')} value={choiceLabel('compost_vendor', values.compost_vendor)} />
            <KeyValue label={t('registration.totalExpenditure')} value={values.total_expenditure ? `₹ ${formatNumber(values.total_expenditure)}` : '—'} />
            <KeyValue label={t('registration.expenditurePerPit')} value={expenditurePerPit(values) ? `₹ ${expenditurePerPit(values)}` : '—'} />
            <KeyValue label={t('registration.forestType')} value={choiceLabel('food_forest_type', values.food_forest_type)} />
            <KeyValue label={t('registration.addons')} value={values.addons.map((v) => choiceLabel('addons', v)).join(', ') || '—'} />
          </ReviewSection>
          <ReviewSection title={t('registration.climatePage')} onPress={() => goTo(3)}>
            <KeyValue label={t('registration.minTemp')} value={values.min_temperature_c || '—'} />
            <KeyValue label={t('registration.maxTemp')} value={values.max_temperature_c || '—'} />
            <KeyValue label={t('registration.waterLogging')} value={values.water_logging_area ? t('common.yes') : t('common.no')} />
            <KeyValue label={t('registration.fireProne')} value={values.fire_prone_area ? t('common.yes') : t('common.no')} />
          </ReviewSection>
          <ReviewSection title={t('registration.newPlantation')} onPress={() => goTo(4)}>
            {values.plants.length === 0 && <Banner tone="error" message={t('registration.missing', { fields: t('registration.newPlantation') })} />}
            {values.plants.map((p, i) => (
              <KeyValue key={i} label={`${t(`tiers.${p.tier}`)}${p.is_existing ? ' *' : ''}`} value={`${p.plant}${p.breed ? ` — ${p.breed}` : ''} × ${p.count}`} />
            ))}
          </ReviewSection>

          {mode === 'register' ? (
            <Card>
              <Field
                label={t('registration.token')}
                hint={t('registration.tokenHint')}
                value={token}
                autoCapitalize="characters"
                onChangeText={(v) => { setToken(v.toUpperCase()); setTokenState(null); }}
                onBlur={checkToken}
                error={tokenState && !tokenState.valid ? tokenState.detail : undefined}
              />
              {tokenState?.valid && <Banner tone="success" message={t('registration.tokenValid')} />}
              <Button big title={t('registration.submit')} icon="checkmark-circle" onPress={submit} loading={submitting} disabled={!token.trim()} />
            </Card>
          ) : (
            <Button big title={t('common.save')} icon="checkmark-circle" onPress={finishEdit} loading={submitting} />
          )}
        </>
      )}
    </Screen>
  );
}

function ReviewSection({ title, children, onPress }: { title: string; children: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <H2>{title}</H2>
          <Body style={{ color: colors.forest, fontWeight: '700' }}>✎</Body>
        </Row>
        {children}
      </Card>
    </Pressable>
  );
}

const FIELD_LABEL_KEYS: Record<string, string> = {
  plot_address: 'registration.plotAddress',
  latitude: 'registration.useMyLocation',
  longitude: 'registration.useMyLocation',
  plot_area_cents: 'registration.plotArea',
  starting_date: 'registration.startingDate',
  land_type: 'registration.landType',
  slope_details: 'registration.slopeDetails',
  present_stage: 'registration.presentStage',
  water_source: 'registration.waterSource',
  irrigation_method: 'registration.irrigationMethod',
  daily_water_usage_litres: 'registration.dailyWaterUsage',
  soil_type: 'registration.soilType',
  wind_condition: 'registration.windCondition',
  boundary_protection: 'registration.boundaryProtection',
  compost_vendor: 'registration.compostVendor',
  total_expenditure: 'registration.totalExpenditure',
  food_forest_type: 'registration.forestType',
  plants: 'registration.newPlantation',
};

const fieldLabel = (t: (k: string) => string) => (f: string) => (FIELD_LABEL_KEYS[f] ? t(FIELD_LABEL_KEYS[f]) : f);
