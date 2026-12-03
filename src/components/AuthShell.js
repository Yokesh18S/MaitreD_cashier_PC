import React from 'react';
import {
  View,
  Text,
  Image,
  ImageBackground,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { Globe } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { useLanguage } from '../contexts/LanguageContext';

const BG_IMAGE = require('../../assets/onboarding-bg.jpg');
const AVATAR_IMAGE = require('../../assets/maitre-avatar.jpg');

export default function AuthShell({ children, showLanguagePicker = true }) {
  const { language, setLanguage, supportedLanguages, fontFamily } = useLanguage();

  return (
    <ImageBackground source={BG_IMAGE} style={styles.bg} resizeMode="cover">
      <View style={styles.overlay}>
        {showLanguagePicker && (
          <View style={styles.topBar}>
            <View style={styles.langWrap}>
              <Globe size={14} color="#DE9426" />
              <Picker
                selectedValue={language}
                onValueChange={(val) => setLanguage(val)}
                style={styles.langPicker}
                dropdownIconColor="#DE9426"
              >
                {supportedLanguages.map((l) => (
                  <Picker.Item
                    key={l.code}
                    label={`${l.nativeLabel} (${l.label})`}
                    value={l.code}
                    color="#111111"
                  />
                ))}
              </Picker>
            </View>
          </View>
        )}

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Centered Brand Header */}
          <View style={styles.brandBlock}>
            <View style={styles.avatarWrap}>
              <Image
                source={AVATAR_IMAGE}
                style={[
                  styles.avatar,
                  Platform.OS === 'web' ? { mixBlendMode: 'lighten' } : null,
                ]}
                resizeMode="cover"
              />
            </View>

            <Text style={[styles.welcomeText, { fontFamily }]}>Welcome To</Text>

            <View style={styles.wordmarkWrap}>
              <View style={styles.wordmarkRow}>
                <Text style={styles.wordmarkWhite}>maitre</Text>
                <Text style={styles.wordmarkGold}>D</Text>
              </View>
              <Svg width={44} height={11} viewBox="0 0 44 11" style={styles.smileArc}>
                <Path
                  d="M 4 2 Q 20 11 38 3"
                  stroke="#DE9426"
                  strokeWidth={3}
                  strokeLinecap="round"
                  fill="none"
                />
              </Svg>
            </View>

            <Text style={styles.tagline}>RESTAURANT MANAGEMENT SYSTEM</Text>
          </View>

          {children}
        </ScrollView>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  bg: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#0A0A0A',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(8, 8, 8, 0.72)',
    ...(Platform.OS === 'web'
      ? {
          backgroundImage:
            'radial-gradient(circle at center, rgba(12,12,12,0.58) 0%, rgba(5,5,5,0.88) 80%)',
        }
      : {}),
  },
  topBar: {
    position: 'absolute',
    top: 16,
    right: 20,
    zIndex: 20,
  },
  langWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(18, 18, 18, 0.85)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingLeft: 10,
  },
  langPicker: {
    width: 155,
    height: 34,
    color: '#E5E7EB',
    backgroundColor: 'transparent',
    borderWidth: 0,
    fontSize: 12,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  brandBlock: {
    alignItems: 'center',
    marginBottom: 24,
  },
  avatarWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    backgroundColor: 'transparent',
  },
  avatar: {
    width: 76,
    height: 76,
  },
  welcomeText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.2,
    marginBottom: 2,
  },
  wordmarkWrap: {
    alignItems: 'flex-start',
    position: 'relative',
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  wordmarkWhite: {
    color: '#FFFFFF',
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 44,
  },
  wordmarkGold: {
    color: '#E89B2D',
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 44,
  },
  smileArc: {
    marginTop: -6,
    marginLeft: 2,
  },
  tagline: {
    color: '#D99B38',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 2.6,
    marginTop: 4,
    textAlign: 'center',
  },
});
