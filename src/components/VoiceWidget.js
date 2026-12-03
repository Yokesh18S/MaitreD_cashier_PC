import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  ActivityIndicator,
  Image,
} from 'react-native';
import { Mic, MicOff, Send, X, Volume2 } from 'lucide-react-native';

const AVATAR_IMAGE = require('../../assets/maitre-avatar.jpg');
import { Audio } from 'expo-av';
import { api } from '../services/api';
import { eventBus } from '../services/eventBus';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { COLORS } from '../utils/theme';

let NativeVoice = null;
if (Platform.OS !== 'web') {
  try {
    NativeVoice = require('@react-native-voice/voice').default;
  } catch (_) {}
}

export default function VoiceWidget() {
  const { user, getActiveRestaurantId } = useAuth();
  const { t, language } = useLanguage();

  const [expanded, setExpanded] = useState(false);
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Hi! Ask me to add items, print bills, open tabs, or query sales.',
    },
  ]);

  const webRecRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const soundRef = useRef(null);

  useEffect(() => {
    if (NativeVoice) {
      NativeVoice.onSpeechResults = (e) => {
        const transcript = e?.value?.[0];
        if (transcript) {
          setListening(false);
          sendQuery(transcript);
        }
      };
      NativeVoice.onSpeechError = () => setListening(false);
    }
    return () => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (webRecRef.current) {
        try {
          webRecRef.current.stop();
        } catch (_) {}
      }
      if (NativeVoice) {
        try {
          NativeVoice.destroy();
        } catch (_) {}
      }
      if (soundRef.current) {
        try {
          soundRef.current.unloadAsync();
        } catch (_) {}
      }
    };
  }, []);

  const speakResponse = async (text, audioUrlOrBase64) => {
    try {
      if (audioUrlOrBase64) {
        if (soundRef.current) await soundRef.current.unloadAsync();
        const { sound } = await Audio.Sound.createAsync({ uri: audioUrlOrBase64 });
        soundRef.current = sound;
        await sound.playAsync();
        return;
      }
      if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = language === 'en' ? 'en-IN' : `${language}-IN`;
        window.speechSynthesis.speak(utter);
      }
    } catch (_) {}
  };

  const handleAssistantActions = (data) => {
    const actions = Array.isArray(data?.actions) ? data.actions : data?.action ? [data.action] : [];
    for (const act of actions) {
      if (!act) continue;
      if (act.type === 'navigate_tab' && act.tab) {
        eventBus.emit('navigate_tab', act.tab);
      } else if (act.type === 'add_to_cart_cashier') {
        eventBus.emit('add_to_cart_cashier', act.payload || act);
      } else if (act.type === 'print_cashier_bill') {
        eventBus.emit('print_cashier_bill', act.payload || act);
      } else if (act.type === 'print_future_bill') {
        eventBus.emit('print_future_bill', act.payload || act);
      }
    }
    if (data?.navigate_tab) {
      eventBus.emit('navigate_tab', data.navigate_tab);
    }
  };

  const sendQuery = async (queryText) => {
    const text = String(queryText || '').trim();
    if (!text) return;

    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, sender: 'user', text }]);
    setInputText('');
    setLoading(true);

    try {
      const res = await api.post('/mcp/voice/ask', {
        query: text,
        text,
        language,
        role: user?.role,
        restaurant_id: getActiveRestaurantId(),
      });
      const reply = res.data?.reply || res.data?.answer || res.data?.message || 'Done.';
      setMessages((prev) => [...prev, { id: `a_${Date.now()}`, sender: 'assistant', text: reply }]);
      handleAssistantActions(res.data);
      await speakResponse(reply, res.data?.audio_url || res.data?.audio_base64);
    } catch (err) {
      const errMsg = err?.response?.data?.detail || 'Assistant unavailable right now.';
      setMessages((prev) => [...prev, { id: `e_${Date.now()}`, sender: 'assistant', text: errMsg }]);
    } finally {
      setLoading(false);
    }
  };

  const toggleVoice = async () => {
    if (listening) {
      setListening(false);
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (Platform.OS === 'web' && webRecRef.current) {
        try {
          webRecRef.current.stop();
        } catch (_) {}
      } else if (NativeVoice) {
        try {
          await NativeVoice.stop();
        } catch (_) {}
      }
      return;
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        setMessages((prev) => [
          ...prev,
          { id: `sys_${Date.now()}`, sender: 'assistant', text: 'Speech recognition unavailable in this browser. Type your command below.' },
        ]);
        return;
      }
      const rec = new SpeechRec();
      rec.lang = language === 'en' ? 'en-IN' : `${language}-IN`;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      webRecRef.current = rec;

      const resetSilence = () => {
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
          try {
            rec.stop();
          } catch (_) {}
          setListening(false);
        }, 5000);
      };

      rec.onstart = () => {
        setListening(true);
        resetSilence();
      };
      rec.onresult = (event) => {
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        const transcript = event.results?.[0]?.[0]?.transcript;
        setListening(false);
        if (transcript) sendQuery(transcript);
      };
      rec.onerror = () => {
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        setListening(false);
      };
      rec.onend = () => {
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        setListening(false);
      };
      rec.start();
    } else if (NativeVoice) {
      try {
        setListening(true);
        await NativeVoice.start(language === 'en' ? 'en-IN' : `${language}-IN`);
      } catch (_) {
        setListening(false);
      }
    }
  };

  if (!expanded) {
    return (
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setExpanded(true)}
        activeOpacity={0.85}
      >
        <Image source={AVATAR_IMAGE} style={styles.fabAvatar} resizeMode="cover" />
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Volume2 size={18} color="#fff" />
          <Text style={styles.headerTitle}>{t('voiceAssistant')}</Text>
        </View>
        <TouchableOpacity onPress={() => setExpanded(false)}>
          <X size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.messages} contentContainerStyle={{ padding: 12, gap: 8 }}>
        {messages.map((m) => (
          <View
            key={m.id}
            style={[styles.bubble, m.sender === 'user' ? styles.userBubble : styles.botBubble]}
          >
            <Text style={[styles.bubbleText, m.sender === 'user' && { color: '#fff' }]}>
              {m.text}
            </Text>
          </View>
        ))}
        {loading && <ActivityIndicator size="small" color={COLORS.accent} />}
      </ScrollView>

      <View style={styles.inputRow}>
        <TouchableOpacity
          style={[styles.micBtn, listening && styles.micBtnActive]}
          onPress={toggleVoice}
        >
          {listening ? <MicOff size={18} color="#fff" /> : <Mic size={18} color={COLORS.accent} />}
        </TouchableOpacity>
        <TextInput
          style={styles.input}
          value={inputText}
          onChangeText={setInputText}
          placeholder="Ask or command..."
          onSubmitEditing={() => sendQuery(inputText)}
          // Allow spacebar inside voice assistant chat input
          {...{ 'data-allow-space': 'true' }}
        />
        <TouchableOpacity style={styles.sendBtn} onPress={() => sendQuery(inputText)}>
          <Send size={16} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 18,
    backgroundColor: '#FFFFFF',
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    zIndex: 999,
  },
  fabAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
  },
  panel: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 340,
    height: 430,
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 14,
    zIndex: 999,
  },
  header: {
    backgroundColor: '#18181B',
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { color: '#fff', fontWeight: '700', fontSize: 14 },
  messages: { flex: 1, backgroundColor: COLORS.surfaceAlt },
  bubble: { maxWidth: '85%', padding: 10, borderRadius: 10 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: COLORS.accent },
  botBubble: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border },
  bubbleText: { fontSize: 13, color: COLORS.text },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: '#fff',
  },
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.accentLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  micBtnActive: { backgroundColor: COLORS.danger },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
