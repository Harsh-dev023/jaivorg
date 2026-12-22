import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { api, errorMessage } from '../../api/client';
import { useAdminFaq, useAdminKnowledge, useAlertRules, usePosts, useSeason, useTokens, useUsers } from '../../api/hooks';
import type { AlertRule, FAQ, KnowledgeItem, Role, SeasonConfig } from '../../api/types';
import { ImageInput } from '../../components/ImageInput';
import { Badge, Banner, Body, Button, Card, Checkbox, ChipSelect, Empty, ErrorView, Field, H2, KeyValue, Label, Loading, Row } from '../../components/ui';
import { formatDate } from '../../i18n';
import { colors, space } from '../../theme';
import { LinkedText } from '../farmer/KnowledgeScreen';
import { PostCard } from '../farmer/CommunityScreens';
import { AdminShell } from './AdminShell';

function confirm(message: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(message)) onYes();
  } else Alert.alert(message, undefined, [{ text: 'Cancel' }, { text: 'OK', style: 'destructive', onPress: onYes }]);
}

// ---------------------------------------------------------------- Manage FAQ

export function FaqAdminScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const q = useAdminFaq();
  const [editing, setEditing] = useState<Partial<FAQ> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-faq'] });
    qc.invalidateQueries({ queryKey: ['faq'] });
  };
  const save = async () => {
    if (!editing) return;
    setError(null);
    try {
      const body = { question: editing.question, answer: editing.answer, order: editing.order ?? 0, is_published: editing.is_published ?? true };
      editing.id ? await api.patch(`/api/admin/faq/${editing.id}/`, body) : await api.post('/api/admin/faq/', body);
      setEditing(null);
      refresh();
    } catch (err) {
      setError(errorMessage(err, t('common.error')));
    }
  };
  return (
    <AdminShell title={t('admin.manageFaq')}>
      {!editing && <Button title={t('faq.addNew')} icon="add" onPress={() => setEditing({ question: '', answer: '' })} style={{ marginBottom: space.md }} />}
      {editing && (
        <Card style={{ backgroundColor: colors.mint }}>
          {error && <Banner tone="error" message={error} />}
          <Field label={t('faq.question')} value={editing.question ?? ''} onChangeText={(v) => setEditing({ ...editing, question: v })} error={editing.question === '' ? undefined : !editing.question?.trim() ? t('common.required') : undefined} />
          <Field label={t('faq.answer')} value={editing.answer ?? ''} onChangeText={(v) => setEditing({ ...editing, answer: v })} multiline hint="YouTube links become tappable" />
          <Checkbox label="Published" value={editing.is_published ?? true} onChange={(v) => setEditing({ ...editing, is_published: v })} />
          <Row>
            <Button title={t('common.save')} onPress={save} disabled={!editing.question?.trim() || !editing.answer?.trim()} style={{ flex: 1 }} />
            <Button title={t('common.cancel')} variant="ghost" onPress={() => setEditing(null)} />
          </Row>
        </Card>
      )}
      {q.isLoading ? <Loading /> : q.error ? <ErrorView onRetry={q.refetch} /> : !q.data?.length ? <Empty message={t('common.noResults')} /> : q.data.map((f) => (
        <Card key={f.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2 style={{ flex: 1 }}>{f.question}</H2>
            {!f.is_published && <Badge text="Hidden" color={colors.muted} />}
          </Row>
          <LinkedText text={f.answer} />
          <Row style={{ marginTop: space.sm }}>
            <Button title={t('common.update')} variant="secondary" onPress={() => setEditing(f)} />
            <Button title={t('common.delete')} variant="danger" onPress={() => confirm(t('faq.confirmDelete'), () => api.del(`/api/admin/faq/${f.id}/`).then(refresh))} />
          </Row>
        </Card>
      ))}
    </AdminShell>
  );
}

// ---------------------------------------------------------------- Community posts

export function CommunityAdminScreen({ navigation }: any) {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const q = usePosts(status || undefined, false, true);
  const items = q.data?.pages.flatMap((p) => p.results) ?? [];
  return (
    <AdminShell title={t('admin.communityPosts')}>
      <ChipSelect label="STATUS" options={[{ value: '', label: t('common.all') }, ...(['open', 'answered', 'resolved'] as const).map((s) => ({ value: s, label: t(`community.status.${s}`) }))]} value={status} onChange={setStatus} />
      {q.isLoading ? <Loading /> : q.error ? <ErrorView onRetry={q.refetch} /> : !items.length ? <Empty message={t('common.noResults')} /> : items.map((p) => (
        <PostCard key={p.id} post={p} onPress={() => navigation.navigate('AdminThread', { postId: p.id, admin: true })} />
      ))}
      {q.hasNextPage && <Button title={t('common.loadMore')} variant="secondary" onPress={() => q.fetchNextPage()} />}
    </AdminShell>
  );
}

// ---------------------------------------------------------------- Registration tokens

export function TokensScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('unused');
  const q = useTokens(filter || undefined);
  const [count, setCount] = useState('5');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const issue = async () => {
    setError(null);
    try {
      await api.post('/api/admin/registration-tokens/', { count: Number(count) || 1, note });
      setNote('');
      qc.invalidateQueries({ queryKey: ['tokens'] });
    } catch (err) {
      setError(errorMessage(err, t('common.error')));
    }
  };
  return (
    <AdminShell title={t('admin.tokens')}>
      <Card style={{ backgroundColor: colors.mint }}>
        <H2>{t('admin.issueTokens')}</H2>
        {error && <Banner tone="error" message={error} />}
        <Row style={{ flexWrap: 'wrap' }}>
          <Field style={{ width: 120 }} label={t('admin.tokenCount')} keyboardType="number-pad" value={count} onChangeText={(v) => setCount(v.replace(/\D/g, '').slice(0, 3))} />
          <Field style={{ flex: 1, minWidth: 200 }} label={t('admin.tokenNote')} value={note} onChangeText={setNote} />
        </Row>
        <Button title={t('admin.issueTokens')} icon="key" onPress={issue} disabled={!Number(count) || Number(count) > 200} />
      </Card>
      <ChipSelect options={[{ value: 'unused', label: t('admin.tokenStatus.unused') }, { value: 'used', label: t('admin.tokenStatus.used') }, { value: '', label: t('common.all') }]} value={filter} onChange={setFilter} />
      {q.isLoading ? <Loading /> : (q.data?.results ?? []).map((tok) => (
        <Card key={tok.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Body style={{ fontSize: 20, fontWeight: '700', letterSpacing: 1 }}>{tok.code}</Body>
            <Row>
              <Badge text={t(`admin.tokenStatus.${tok.status}`)} color={tok.status === 'unused' ? colors.forest : colors.muted} />
              <Button title={t('admin.copy')} variant="ghost" icon="copy-outline" onPress={() => Clipboard.setStringAsync(tok.code)} />
            </Row>
          </Row>
          <Body muted style={{ fontSize: 13 }}>
            {tok.note ? `${tok.note} · ` : ''}{formatDate(tok.issued_at)}{tok.used_by_name ? ` · ${tok.used_by_name} (${formatDate(tok.used_at)})` : ''}
          </Body>
        </Card>
      ))}
    </AdminShell>
  );
}

// ---------------------------------------------------------------- Knowledge base

const KB_CATEGORIES = ['presentation', 'classes_tutorials', 'study_reports', 'seminar', 'articles', 'food_preparation_videos', 'soil_testing_kit', 'drip_irrigation'];

export function KnowledgeAdminScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const q = useAdminKnowledge();
  const [editing, setEditing] = useState<(Partial<KnowledgeItem> & { file_key?: string; thumbnail_key?: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-knowledge'] });
    qc.invalidateQueries({ queryKey: ['knowledge'] });
  };
  const save = async () => {
    if (!editing) return;
    setError(null);
    const body: Record<string, unknown> = {
      title: editing.title, category: editing.category, item_type: editing.item_type ?? 'link', description: editing.description ?? '',
      url: editing.url ?? '', order: editing.order ?? 0, is_published: editing.is_published ?? true,
    };
    if (editing.file_key) body.file = editing.file_key;
    if (editing.thumbnail_key) body.thumbnail = editing.thumbnail_key;
    try {
      editing.id ? await api.patch(`/api/admin/knowledge/${editing.id}/`, body) : await api.post('/api/admin/knowledge/', body);
      setEditing(null);
      refresh();
    } catch (err) {
      setError(errorMessage(err, t('common.error')));
    }
  };
  return (
    <AdminShell title={t('admin.knowledge')}>
      {!editing && <Button title={t('common.add')} icon="add" onPress={() => setEditing({ category: 'articles', item_type: 'link' })} style={{ marginBottom: space.md }} />}
      {editing && (
        <Card style={{ backgroundColor: colors.mint }}>
          {error && <Banner tone="error" message={error} />}
          <Field label={t('admin.knowledgeForm.title')} value={editing.title ?? ''} onChangeText={(v) => setEditing({ ...editing, title: v })} />
          <ChipSelect label={t('admin.knowledgeForm.category')} options={KB_CATEGORIES.map((c) => ({ value: c, label: t(`knowledge.categories.${c}`) }))} value={editing.category} onChange={(v) => setEditing({ ...editing, category: v })} />
          <ChipSelect label={t('admin.knowledgeForm.type')} options={['video', 'pdf', 'link', 'article'].map((v) => ({ value: v, label: v.toUpperCase() }))} value={editing.item_type} onChange={(v) => setEditing({ ...editing, item_type: v as any })} />
          <Field label={t('admin.knowledgeForm.url')} value={editing.url ?? ''} autoCapitalize="none" keyboardType="url" onChangeText={(v) => setEditing({ ...editing, url: v })} />
          <Field label={t('admin.knowledgeForm.description')} value={editing.description ?? ''} multiline onChangeText={(v) => setEditing({ ...editing, description: v })} />
          <ImageInput label={t('admin.knowledgeForm.thumbnail')} value={editing.thumbnail} purpose="knowledge_thumb" onChange={(key) => setEditing({ ...editing, thumbnail_key: key })} />
          <Row>
            <Button title={t('common.save')} onPress={save} disabled={!editing.title?.trim()} style={{ flex: 1 }} />
            <Button title={t('common.cancel')} variant="ghost" onPress={() => setEditing(null)} />
          </Row>
        </Card>
      )}
      {(q.data?.results ?? []).map((k) => (
        <Card key={k.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2 style={{ flex: 1 }}>{k.title}</H2>
            <Badge text={k.category_label} />
          </Row>
          <Body muted numberOfLines={1}>{k.url || k.file}</Body>
          <Row style={{ marginTop: space.sm }}>
            <Button title={t('common.update')} variant="secondary" onPress={() => setEditing(k)} />
            <Button title={t('common.delete')} variant="danger" onPress={() => confirm(`${t('common.delete')}: ${k.title}?`, () => api.del(`/api/admin/knowledge/${k.id}/`).then(refresh))} />
          </Row>
        </Card>
      ))}
    </AdminShell>
  );
}

// ---------------------------------------------------------------- Season dates and alert rules

const SEASON_ROWS: [string, keyof SeasonConfig, keyof SeasonConfig][] = [
  ['admin.season.monsoonStart', 'monsoon_start_month', 'monsoon_start_day'],
  ['admin.season.monsoonEnd', 'monsoon_end_month', 'monsoon_end_day'],
  ['admin.season.summerStart', 'summer_start_month', 'summer_start_day'],
  ['admin.season.summerEnd', 'summer_end_month', 'summer_end_day'],
];

export function SeasonScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const season = useSeason();
  const rules = useAlertRules();
  const [form, setForm] = useState<SeasonConfig | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const months = t('months', { returnObjects: true }) as string[];
  const s = form ?? season.data;

  const saveSeason = async () => {
    try {
      await api.patch('/api/admin/season-config/', s);
      setForm(null);
      qc.invalidateQueries({ queryKey: ['season'] });
      setMessage({ tone: 'success', text: t('admin.updated') });
    } catch (err) {
      setMessage({ tone: 'error', text: errorMessage(err, t('common.error')) });
    }
  };
  const saveRule = async (rule: AlertRule, patch: Partial<AlertRule>) => {
    try {
      await api.patch(`/api/admin/alert-rules/${rule.id}/`, patch);
      qc.invalidateQueries({ queryKey: ['alert-rules'] });
    } catch (err) {
      setMessage({ tone: 'error', text: errorMessage(err, t('common.error')) });
    }
  };

  if (season.isLoading || !s) return <AdminShell title={t('admin.season.title')}><Loading /></AdminShell>;
  return (
    <AdminShell title={t('admin.season.title')}>
      {message && <Banner tone={message.tone} message={message.text} />}
      <Card>
        <H2>{t('admin.season.title')}</H2>
        {SEASON_ROWS.map(([label, mKey, dKey]) => (
          <View key={label} style={{ marginBottom: space.sm }}>
            <Label>{t(label)}</Label>
            <ChipSelect options={months.map((m, i) => ({ value: String(i + 1), label: m }))} value={String(s[mKey])} onChange={(v) => setForm({ ...s, [mKey]: Number(v) })} />
            <Field style={{ width: 120 }} label={t('admin.season.day')} keyboardType="number-pad" value={String(s[dKey])} onChangeText={(v) => setForm({ ...s, [dKey]: Number(v.replace(/\D/g, '').slice(0, 2)) || 1 })} />
          </View>
        ))}
        <Field style={{ width: 200 }} label={t('admin.season.preMonsoon')} keyboardType="number-pad" value={String(s.pre_monsoon_days)} onChangeText={(v) => setForm({ ...s, pre_monsoon_days: Number(v.replace(/\D/g, '').slice(0, 2)) || 1 })} />
        <Button title={t('common.save')} onPress={saveSeason} disabled={!form} />
      </Card>
      <H2>{t('admin.season.rules')}</H2>
      {(rules.data?.results ?? []).map((r) => (
        <RuleCard key={r.id} rule={r} onSave={(patch) => saveRule(r, patch)} />
      ))}
    </AdminShell>
  );
}

function RuleCard({ rule, onSave }: { rule: AlertRule; onSave: (patch: Partial<AlertRule>) => void }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(rule.title);
  const [message, setMessage] = useState(rule.message);
  const [interval, setInterval_] = useState(rule.interval_days ? String(rule.interval_days) : '');
  const critical = rule.alert_type === 'fire' || rule.alert_type === 'water_logging';
  return (
    <Card style={{ borderLeftWidth: 5, borderLeftColor: critical ? colors.critical : colors.leaf }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <H2 style={{ flex: 1 }}>{t(`alertTypes.${rule.alert_type}`)}</H2>
        {critical && <Badge text="CRITICAL" color={colors.critical} />}
      </Row>
      <Checkbox label={t('admin.season.enabled')} value={rule.enabled} onChange={(v) => onSave({ enabled: v })} />
      <Field label="Title" value={title} onChangeText={setTitle} />
      <Field label={t('admin.message')} value={message} onChangeText={setMessage} multiline />
      {['water_logging', 'fire', 'filter_cleaning'].includes(rule.alert_type) && (
        <Field style={{ width: 200 }} label={t('admin.season.interval')} keyboardType="number-pad" value={interval} onChangeText={(v) => setInterval_(v.replace(/\D/g, ''))} />
      )}
      {rule.last_run_at && <Body muted style={{ fontSize: 12 }}>{t('admin.season.lastRun', { date: formatDate(rule.last_run_at) })}</Body>}
      <Button title={t('common.save')} variant="secondary" onPress={() => onSave({ title, message, interval_days: interval ? Number(interval) : null })} style={{ marginTop: space.sm }} />
    </Card>
  );
}

// ---------------------------------------------------------------- Users (super admin)

export function UsersScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const q = useUsers(search);
  const [error, setError] = useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      qc.invalidateQueries({ queryKey: ['users'] });
    } catch (err) {
      setError(errorMessage(err, t('common.error')));
    }
  };
  return (
    <AdminShell title={t('admin.users')}>
      <Field placeholder={t('common.search')} value={search} onChangeText={setSearch} />
      {error && <Banner tone="error" message={error} />}
      {(q.data?.results ?? []).map((u) => (
        <Card key={u.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2 style={{ flex: 1 }}>{u.name}</H2>
            {!u.is_active && <Badge text="Disabled" color={colors.danger} />}
            {u.is_locked && <Badge text="Locked" color={colors.warning} />}
          </Row>
          <KeyValue label={t('profile.phone')} value={u.phone} />
          <KeyValue label={t('home.myForest')} value={u.forest_count} />
          <ChipSelect label={t('admin.role')} options={(['user', 'admin', 'super_admin'] as Role[]).map((r) => ({ value: r, label: r }))} value={u.role} onChange={(role) => confirm(`${t('admin.makeRole')}: ${u.name} → ${role}?`, () => act(() => api.post(`/api/admin/users/${u.id}/role/`, { role })))} />
          <Button
            title={u.is_active ? t('admin.deactivate') : t('admin.activate')}
            variant={u.is_active ? 'danger' : 'secondary'}
            onPress={() => confirm(`${u.is_active ? t('admin.deactivate') : t('admin.activate')}: ${u.name}?`, () => act(() => api.post(`/api/admin/users/${u.id}/active/`, { is_active: !u.is_active })))}
          />
        </Card>
      ))}
    </AdminShell>
  );
}
