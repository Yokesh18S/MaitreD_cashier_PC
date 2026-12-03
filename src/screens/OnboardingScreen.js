import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import AuthShell from '../components/AuthShell';

const ROLE_PORTALS = [
  {
    role: 'SUPER_ADMIN',
    code: 'SA',
    title: 'Super Admin',
    subtitle: 'Manage hotels, venues & managers',
  },
  {
    role: 'HOTEL_ADMIN',
    code: 'HM',
    title: 'Hotel Manager',
    subtitle: 'Manage daily restaurant operations',
  },
  {
    role: 'CASHIER',
    code: 'CA',
    title: 'Cashier',
    subtitle: 'Manage cash payments and bill generation',
  },
];

export default function OnboardingScreen({ navigation }) {
  const { selectRole } = useAuth();
  const { fontFamily } = useLanguage();
  const [hoveredRole, setHoveredRole] = useState(null);

  const handleSelect = async (role) => {
    await selectRole(role);
    navigation.navigate('Login', { role });
  };

  return (
    <AuthShell showLanguagePicker>
      <View style={styles.sectionHeader}>
        <Text style={[styles.heading, { fontFamily }]}>Choose Your Role</Text>
        <Text style={[styles.subheading, { fontFamily }]}>
          Select your portal to access operational tools
        </Text>
      </View>

      <View style={styles.cardsColumn}>
        {ROLE_PORTALS.map((portal) => {
          const isHovered = hoveredRole === portal.role;
          return (
            <TouchableOpacity
              key={portal.role}
              style={[styles.roleCard, isHovered && styles.roleCardHovered]}
              onPress={() => handleSelect(portal.role)}
              activeOpacity={0.85}
              onMouseEnter={() => setHoveredRole(portal.role)}
              onMouseLeave={() => setHoveredRole(null)}
            >
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{portal.code}</Text>
              </View>

              <View style={styles.cardBody}>
                <Text style={[styles.cardTitle, { fontFamily }]}>{portal.title}</Text>
                <Text style={[styles.cardSubtitle, { fontFamily }]}>{portal.subtitle}</Text>
              </View>

              <ChevronRight size={17} color="#E89B2D" />
            </TouchableOpacity>
          );
        })}
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  subheading: {
    color: '#8E9299',
    fontSize: 12.5,
    marginTop: 6,
    textAlign: 'center',
  },
  cardsColumn: {
    width: '100%',
    maxWidth: 380,
    gap: 11,
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(18, 18, 18, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 14,
  },
  roleCardHovered: {
    borderColor: 'rgba(232, 155, 45, 0.65)',
    backgroundColor: 'rgba(28, 24, 18, 0.94)',
  },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#DE9426',
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  cardBody: {
    flex: 1,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  cardSubtitle: {
    color: '#8E9299',
    fontSize: 11.5,
    marginTop: 2,
  },
});
