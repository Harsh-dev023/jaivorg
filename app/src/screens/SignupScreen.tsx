import React from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { Screen } from '../components/Screen';
import { Button, H1 } from '../components/ui';
import { ProfileForm } from './ProfileForm';

export function SignupScreen({ navigation }: any) {
  const { t } = useTranslation();
  const { register } = useAuth();
  return (
    <Screen title={t('auth.signupTitle')} showHome={false} maxWidth={560}>
      <H1>{t('auth.signupTitle')}</H1>
      <ProfileForm withPassword submitLabel={t('auth.createAccount')} onSubmit={async (body) => void (await register(body))} />
      <Button variant="ghost" title={t('auth.haveAccount')} onPress={() => navigation.replace('Login')} />
    </Screen>
  );
}
