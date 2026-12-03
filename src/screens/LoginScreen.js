import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { ArrowLeft, LogIn } from 'lucide-react-native';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import AuthShell from '../components/AuthShell';

const ROLE_META = {
  SUPER_ADMIN: { code: 'SA', label: 'Super Admin' },
  HOTEL_ADMIN: { code: 'HM', label: 'Hotel Manager' },
  CASHIER: { code: 'CA', label: 'Cashier' },
};

export default function LoginScreen({ route, navigation }) {
  const { selectedRole, login } = useAuth();
  const { t, fontFamily } = useLanguage();
  const role = route?.params?.role || selectedRole || 'CASHIER';
  const meta = ROLE_META[role] || ROLE_META.CASHIER;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }

    setLoading(true);
    try {
      await login({ email: email.trim(), password, role });
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          err?.response?.data?.message ||
          err?.message ||
          'Authentication failed'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell showLanguagePicker={false}>
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.navigate('Onboarding')}
          >
            <ArrowLeft size={15} color="#DE9426" />
            <Text style={styles.backText}>{t('backToRoles')}</Text>
          </TouchableOpacity>

          <View style={styles.rolePill}>
            <View style={styles.miniBadge}>
              <Text style={styles.miniBadgeText}>{meta.code}</Text>
            </View>
            <Text style={styles.rolePillText}>{meta.label}</Text>
          </View>
        </View>

        <Text style={[styles.title, { fontFamily }]}>Sign In to Portal</Text>
        <Text style={styles.subtitle}>
          Enter your assigned credentials to access {meta.label.toLowerCase()} tools.
          Your restaurant branch is automatically assigned from your account.
        </Text>

        {error ? <Text style={styles.errorBox}>{error}</Text> : null}

        <View style={styles.field}>
          <Text style={styles.label}>{t('email')}</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="cashier@maitred.com"
            placeholderTextColor="#6B7280"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('password')}</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            placeholderTextColor="#6B7280"
            onSubmitEditing={handleSubmit}
          />
        </View>

        <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#111111" />
          ) : (
            <>
              <LogIn size={17} color="#111111" />
              <Text style={styles.submitText}>{t('loginBtn')}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: 'rgba(18, 18, 18, 0.90)',
    borderRadius: 14,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  backText: {
    fontSize: 12.5,
    color: '#DE9426',
    fontWeight: '600',
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(222, 148, 38, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(222, 148, 38, 0.35)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  miniBadge: {
    width: 20,
    height: 20,
    borderRadius: 5,
    backgroundColor: '#DE9426',
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  rolePillText: {
    color: '#F3F4F6',
    fontSize: 12,
    fontWeight: '700',
  },
  title: {
    fontSize: 21,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 12,
    color: '#8E9299',
    marginTop: 4,
    marginBottom: 16,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 10,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 7,
  },
  tabActive: {
    backgroundColor: '#DE9426',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  tabTextActive: {
    color: '#111111',
  },
  errorBox: {
    backgroundColor: 'rgba(220, 38, 38, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.4)',
    color: '#FCA5A5',
    padding: 10,
    borderRadius: 8,
    fontSize: 12.5,
    marginBottom: 12,
  },
  infoBox: {
    backgroundColor: 'rgba(22, 163, 74, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(22, 163, 74, 0.4)',
    color: '#86EFAC',
    padding: 10,
    borderRadius: 8,
    fontSize: 12.5,
    marginBottom: 12,
  },
  field: {
    marginBottom: 12,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D1D5DB',
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  pickerWrap: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  picker: {
    height: 42,
    color: '#FFFFFF',
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  submitBtn: {
    marginTop: 8,
    backgroundColor: '#DE9426',
    borderRadius: 10,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  submitText: {
    color: '#111111',
    fontSize: 14.5,
    fontWeight: '800',
  },
});
