import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

import { useAuth } from '../auth/AuthContext';
import { Loading } from '../components/ui';
import { AdminHomeScreen } from '../screens/admin/AdminHomeScreen';
import { AnalyticsScreen } from '../screens/admin/AnalyticsScreen';
import { FilterScreen } from '../screens/admin/FilterScreen';
import { ForestDetailScreen } from '../screens/admin/ForestDetailScreen';
import { ForestsScreen } from '../screens/admin/ForestsScreen';
import { CommunityAdminScreen, FaqAdminScreen, KnowledgeAdminScreen, SeasonScreen, TokensScreen, UsersScreen } from '../screens/admin/ManageScreens';
import { NotifyScreen } from '../screens/admin/NotifyScreen';
import { CommunityScreen, PostIssueScreen, ThreadScreen } from '../screens/farmer/CommunityScreens';
import { HomeScreen } from '../screens/farmer/HomeScreen';
import { InboxScreen } from '../screens/farmer/InboxScreen';
import { FAQScreen, KnowledgeCategoryScreen, KnowledgeScreen } from '../screens/farmer/KnowledgeScreen';
import { MyForestsScreen } from '../screens/farmer/MyForestsScreen';
import { NearbyScreen, PublicForestScreen } from '../screens/farmer/NearbyScreen';
import { OverviewScreen } from '../screens/farmer/OverviewScreen';
import { PhotosScreen } from '../screens/farmer/PhotosScreen';
import { EditProfileScreen, ProfileScreen } from '../screens/farmer/ProfileScreen';
import { SoilTestScreen } from '../screens/farmer/SoilTestScreen';
import { LandingScreen } from '../screens/LandingScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { RegistrationScreen } from '../screens/registration/RegistrationScreen';
import { SignupScreen } from '../screens/SignupScreen';

const Stack = createNativeStackNavigator();
const options = { headerShown: false, animation: 'slide_from_right' as const };

export function RootNavigator() {
  const { status, isAdmin } = useAuth();
  if (status === 'loading') return <Loading />;

  if (status === 'signedOut')
    return (
      <Stack.Navigator screenOptions={options}>
        <Stack.Screen name="Landing" component={LandingScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Signup" component={SignupScreen} />
      </Stack.Navigator>
    );

  if (isAdmin)
    return (
      <Stack.Navigator screenOptions={options}>
        <Stack.Screen name="AdminHome" component={AdminHomeScreen} />
        <Stack.Screen name="AdminOverview" component={AnalyticsScreen} />
        <Stack.Screen name="AdminAnalytics" component={AnalyticsScreen} />
        <Stack.Screen name="AdminForests" component={ForestsScreen} />
        <Stack.Screen name="AdminFilters" component={FilterScreen} />
        <Stack.Screen name="AdminForestDetail" component={ForestDetailScreen} />
        <Stack.Screen name="AdminPhotos" component={PhotosScreen} />
        <Stack.Screen name="AdminNotify" component={NotifyScreen} />
        <Stack.Screen name="AdminFaq" component={FaqAdminScreen} />
        <Stack.Screen name="AdminCommunity" component={CommunityAdminScreen} />
        <Stack.Screen name="AdminThread" component={ThreadScreen} />
        <Stack.Screen name="AdminTokens" component={TokensScreen} />
        <Stack.Screen name="AdminKnowledge" component={KnowledgeAdminScreen} />
        <Stack.Screen name="AdminSeason" component={SeasonScreen} />
        <Stack.Screen name="AdminUsers" component={UsersScreen} />
      </Stack.Navigator>
    );

  return (
    <Stack.Navigator screenOptions={options}>
      <Stack.Screen name="Home" component={HomeScreen} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="MyForests" component={MyForestsScreen} />
      <Stack.Screen name="Registration" component={RegistrationScreen} />
      <Stack.Screen name="Overview" component={OverviewScreen} />
      <Stack.Screen name="Photos" component={PhotosScreen} />
      <Stack.Screen name="SoilTest" component={SoilTestScreen} />
      <Stack.Screen name="Nearby" component={NearbyScreen} />
      <Stack.Screen name="PublicForest" component={PublicForestScreen} />
      <Stack.Screen name="Knowledge" component={KnowledgeScreen} />
      <Stack.Screen name="KnowledgeCategory" component={KnowledgeCategoryScreen} />
      <Stack.Screen name="FAQ" component={FAQScreen} />
      <Stack.Screen name="Community" component={CommunityScreen} />
      <Stack.Screen name="PostIssue" component={PostIssueScreen} />
      <Stack.Screen name="Thread" component={ThreadScreen} />
      <Stack.Screen name="Inbox" component={InboxScreen} />
    </Stack.Navigator>
  );
}
