import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from './client';
import type {
  AdminFoodForest,
  AdminUser,
  AlertRule,
  Analytics,
  FAQ,
  FoodForest,
  ForestFilters,
  ForestListItem,
  Highlight,
  InboxItem,
  KnowledgeItem,
  NotificationLog,
  Overview,
  Paginated,
  PhotoStage,
  Post,
  RegistrationToken,
  SeasonConfig,
  SoilTest,
} from './types';

export const keys = {
  myForests: ['forests', 'mine'] as const,
  forest: (id: number) => ['forests', id] as const,
  overview: (id: number) => ['forests', id, 'overview'] as const,
  photoStages: (id: number) => ['forests', id, 'photos'] as const,
  soilTests: (id: number) => ['forests', id, 'soil'] as const,
};

function toQuery(filters: ForestFilters) {
  const q: Record<string, any> = {};
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    q[k] = typeof v === 'boolean' ? String(v) : v;
  }
  return q;
}

// ---------------------------------------------------------------- farmer

export const useMyForests = () =>
  useQuery({ queryKey: keys.myForests, queryFn: () => api.get<Paginated<ForestListItem>>('/api/forests/', { page_size: 50 }) });

export const useForest = (id?: number) =>
  useQuery({ queryKey: keys.forest(id!), queryFn: () => api.get<FoodForest>(`/api/forests/${id}/`), enabled: !!id });

export const useOverview = (id: number) =>
  useQuery({ queryKey: keys.overview(id), queryFn: () => api.get<Overview>(`/api/forests/${id}/overview/`) });

export const usePhotoStages = (id: number, admin = false) =>
  useQuery({
    queryKey: [...keys.photoStages(id), admin],
    queryFn: () => api.get<{ starting_date: string | null; stages: PhotoStage[] }>(`/api/${admin ? 'admin/' : ''}forests/${id}/photo-stages/`),
  });

export const useSoilTests = (id: number) =>
  useQuery({ queryKey: keys.soilTests(id), queryFn: () => api.get<SoilTest[]>(`/api/forests/${id}/soil-tests/`) });

export function useAddSoilTest(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<SoilTest>) => api.post<SoilTest>(`/api/forests/${id}/soil-tests/`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.soilTests(id) }),
  });
}

export function useRecordJeevamrutham(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (given_on: string) => api.post(`/api/forests/${id}/jeevamrutham/`, { given_on }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.overview(id) }),
  });
}

export const useNearby = (params: { q?: string; lat?: number; lng?: number }) =>
  useInfiniteQuery({
    queryKey: ['nearby', params],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.get<Paginated<ForestListItem>>('/api/forests/nearby/', { ...params, page: pageParam }),
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    placeholderData: keepPreviousData,
  });

export const usePublicForest = (id: number) =>
  useQuery({ queryKey: ['public-forest', id], queryFn: () => api.get<ForestListItem & { plant_table: any[] }>(`/api/forests/public/${id}/`) });

export const useHighlights = () => useQuery({ queryKey: ['highlights'], queryFn: () => api.get<Highlight[]>('/api/highlights/current/') });

export const useFaq = () => useQuery({ queryKey: ['faq'], queryFn: () => api.get<FAQ[]>('/api/faq/') });

export const useKnowledge = () => useQuery({ queryKey: ['knowledge'], queryFn: () => api.get<KnowledgeItem[]>('/api/knowledge/') });

export const usePublicConfig = () =>
  useQuery({
    queryKey: ['config'],
    queryFn: () => api.get<{ website_url: string; whatsapp_url: string; youtube_url: string }>('/api/config/'),
    staleTime: Infinity,
  });

export const useInbox = () =>
  useInfiniteQuery({
    queryKey: ['inbox'],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.get<Paginated<InboxItem>>('/api/notifications/', { page: pageParam }),
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
  });

export const useUnreadCount = () =>
  useQuery({ queryKey: ['inbox', 'unread'], queryFn: () => api.get<{ unread: number }>('/api/notifications/unread-count/'), refetchInterval: 120_000 });

export const usePosts = (status?: string, mine?: boolean, admin = false) =>
  useInfiniteQuery({
    queryKey: ['posts', status, mine, admin],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      api.get<Paginated<Post>>(admin ? '/api/admin/community/posts/' : '/api/community/posts/', { status, mine: mine ? 1 : undefined, page: pageParam }),
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
  });

export const usePost = (id: number, admin = false) =>
  useQuery({ queryKey: ['post', id, admin], queryFn: () => api.get<Post>(`/api/${admin ? 'admin/' : ''}community/posts/${id}/`) });

export const useMyPlants = () =>
  useQuery({ queryKey: ['my-plants'], queryFn: () => api.get<{ id: number; label: string; tier: string; food_forest: string }[]>('/api/community/my-plants/') });

// ---------------------------------------------------------------- admin

export const useAdminForests = (filters: ForestFilters) =>
  useInfiniteQuery({
    queryKey: ['admin-forests', filters],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.get<Paginated<ForestListItem>>('/api/admin/forests/', { ...toQuery(filters), page: pageParam, page_size: 30 }),
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    placeholderData: keepPreviousData,
  });

export const fetchAllIds = (filters: ForestFilters) => api.get<{ ids: number[]; count: number }>('/api/admin/forests/ids/', toQuery(filters));

export const useAdminForest = (id: number) =>
  useQuery({ queryKey: ['admin-forest', id], queryFn: () => api.get<AdminFoodForest>(`/api/admin/forests/${id}/`) });

export const useAnalytics = (year?: number, stage?: string) =>
  useQuery({ queryKey: ['analytics', year, stage], queryFn: () => api.get<Analytics>('/api/admin/analytics/', { year, stage }), placeholderData: keepPreviousData });

export const useAdminFaq = () => useQuery({ queryKey: ['admin-faq'], queryFn: () => api.get<FAQ[]>('/api/admin/faq/') });

export const useNotificationLog = () =>
  useQuery({ queryKey: ['notification-log'], queryFn: () => api.get<Paginated<NotificationLog>>('/api/admin/notifications/') });

export const useTokens = (status?: string) =>
  useQuery({ queryKey: ['tokens', status], queryFn: () => api.get<Paginated<RegistrationToken>>('/api/admin/registration-tokens/', { status, page_size: 100 }) });

export const useSeason = () => useQuery({ queryKey: ['season'], queryFn: () => api.get<SeasonConfig>('/api/admin/season-config/') });

export const useAlertRules = () => useQuery({ queryKey: ['alert-rules'], queryFn: () => api.get<Paginated<AlertRule>>('/api/admin/alert-rules/') });

export const useAdminKnowledge = () =>
  useQuery({ queryKey: ['admin-knowledge'], queryFn: () => api.get<Paginated<KnowledgeItem>>('/api/admin/knowledge/', { page_size: 100 }) });

export const useUsers = (search: string) =>
  useQuery({ queryKey: ['users', search], queryFn: () => api.get<Paginated<AdminUser>>('/api/admin/users/', { search, page_size: 50 }), placeholderData: keepPreviousData });

export { toQuery };
