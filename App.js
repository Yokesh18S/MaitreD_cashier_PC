import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { StatusBar } from 'expo-status-bar';

import { LanguageProvider } from './src/contexts/LanguageContext';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import OnboardingScreen from './src/screens/OnboardingScreen';
import LoginScreen from './src/screens/LoginScreen';
import CashierDashboard from './src/screens/CashierDashboard';
import ManagerDashboard from './src/screens/ManagerDashboard';
import AdminDashboard from './src/screens/AdminDashboard';
import OfflineSetupModal from './src/components/OfflineSetupModal';
import { COLORS } from './src/utils/theme';

const Stack = createStackNavigator();

function RootNavigator() {
  const { user, isLoading } = useAuth();
  const [showOfflineSetup, setShowOfflineSetup] = useState(false);

  useEffect(() => {
    (async () => {
      if (typeof window !== 'undefined' && window.electronAPI?.getOfflineSetupStatus) {
        try {
          const status = await window.electronAPI.getOfflineSetupStatus();
          if (status && !status.configured) {
            setShowOfflineSetup(true);
          }
        } catch (_) {}
      }
    })();
  }, []);

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg }}>
        <ActivityIndicator size="large" color={COLORS.accent} />
      </View>
    );
  }

  return (
    <>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {!user ? (
            <>
              <Stack.Screen name="Onboarding" component={OnboardingScreen} />
              <Stack.Screen name="Login" component={LoginScreen} />
            </>
          ) : user.role === 'SUPER_ADMIN' ? (
            <Stack.Screen name="AdminDashboard" component={AdminDashboard} />
          ) : user.role === 'HOTEL_ADMIN' ? (
            <Stack.Screen name="ManagerDashboard" component={ManagerDashboard} />
          ) : (
            <Stack.Screen name="CashierDashboard" component={CashierDashboard} />
          )}
        </Stack.Navigator>
      </NavigationContainer>

      <OfflineSetupModal
        visible={showOfflineSetup}
        onComplete={() => setShowOfflineSetup(false)}
      />
    </>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <StatusBar style="auto" />
        <RootNavigator />
      </AuthProvider>
    </LanguageProvider>
  );
}
