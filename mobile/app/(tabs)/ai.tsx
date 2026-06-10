import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  Pressable,
  TouchableOpacity,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Animated,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useStripe } from "@stripe/stripe-react-native";
import { useTheme, ThemeColors, spacing, radii } from "../../lib/theme";
import { useChat, PaymentOutcome } from "../../lib/use-chat";
import { ChatMessage, PaymentRequired } from "../../lib/chat-types";
import { lightTap, mediumTap, successTap } from "../../lib/haptics";
import { useAuth } from "../../lib/auth";
import { useToast } from "../../lib/toast";
import ChatBubble from "../../components/chat/ChatBubble";
import TypingIndicator from "../../components/chat/TypingIndicator";
import QuickReplyChips from "../../components/chat/QuickReplyChips";
import ChatHero from "../../components/chat/ChatHero";

export default function AIScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const { refreshUser } = useAuth();
  const { showToast } = useToast();

  const handlePaymentRequired = useCallback(
    async (info: PaymentRequired): Promise<PaymentOutcome> => {
      const initRes = await initPaymentSheet({
        paymentIntentClientSecret: info.client_secret,
        merchantDisplayName: "Coffee Chain",
        allowsDelayedPaymentMethods: false,
      });
      if (initRes.error) {
        showToast(`Eroare la initializarea platii: ${initRes.error.message}`);
        return "failed";
      }
      const presentRes = await presentPaymentSheet();
      if (presentRes.error) {
        if (presentRes.error.code === "Canceled") {
          showToast("Plata anulata");
          return "cancelled";
        }
        showToast(`Eroare plata: ${presentRes.error.message}`);
        return "failed";
      }
      successTap();
      showToast("Plata confirmata! Comanda ta e in pregatire.");
      return "success";
    },
    [initPaymentSheet, presentPaymentSheet, showToast]
  );

  const handlePaymentResolved = useCallback(
    (outcome: PaymentOutcome) => {
      if (outcome === "success") {
        // Loyalty points / credit may have changed; refresh on success only.
        refreshUser();
      }
    },
    [refreshUser]
  );

  const { messages, isLoading, suggestedReplies, sendMessage, clearChat } = useChat({
    onPaymentRequired: handlePaymentRequired,
    onPaymentResolved: handlePaymentResolved,
  });
  const [inputText, setInputText] = useState("");
  const inputRef = useRef<TextInput>(null);

  const isFresh = messages.length === 1 && messages[0].role === "assistant" && messages[0].id === "welcome";

  const heroOpacity = useRef(new Animated.Value(1)).current;
  const heroTranslate = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(heroOpacity, {
        toValue: isFresh ? 1 : 0,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(heroTranslate, {
        toValue: isFresh ? 0 : -12,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isFresh, heroOpacity, heroTranslate]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.55, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  function handleSend() {
    const text = inputText.trim();
    if (!text || isLoading) return;
    mediumTap();
    setInputText("");
    sendMessage(text);
  }

  function handleQuickReply(reply: string) {
    setInputText("");
    sendMessage(reply);
  }

  function handleHeroPick(query: string) {
    sendMessage(query);
  }

  function handleProductSelect(productName: string) {
    sendMessage(`Vreau sa adaug ${productName} in cos`);
  }

  function handleClear() {
    lightTap();
    clearChat();
  }

  function renderItem({ item }: { item: ChatMessage }) {
    return (
      <ChatBubble
        message={item}
        colors={colors}
        isDark={isDark}
        onProductSelect={handleProductSelect}
      />
    );
  }

  const reversedMessages = useMemo(() => [...messages].reverse(), [messages]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient
        colors={[colors.background, colors.surface, colors.background]}
        locations={[0, 0.25, 1]}
        style={StyleSheet.absoluteFill}
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        <View style={styles.flex}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <LinearGradient
                colors={[colors.primary, colors.primaryLight]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.avatar}
              >
                <Ionicons name="sparkles" size={18} color="#FFFFFF" />
              </LinearGradient>
              <View>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Barista AI</Text>
                <View style={styles.statusRow}>
                  <Animated.View
                    style={[
                      styles.statusDot,
                      { backgroundColor: colors.success, opacity: pulse },
                    ]}
                  />
                  <Text style={[styles.statusText, { color: colors.textMuted }]}>
                    Online · raspunde instant
                  </Text>
                </View>
              </View>
            </View>
            {!isFresh && (
              <TouchableOpacity
                onPress={handleClear}
                style={[styles.clearBtn, { backgroundColor: colors.surfaceAlt }]}
                accessibilityLabel="Sterge conversatia"
                accessibilityRole="button"
              >
                <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          {isFresh ? (
            <Animated.View
              style={[
                styles.flex,
                { opacity: heroOpacity, transform: [{ translateY: heroTranslate }] },
              ]}
            >
              <ChatHero colors={colors} isDark={isDark} onPick={handleHeroPick} />
            </Animated.View>
          ) : (
            <FlatList
              style={styles.flex}
              data={reversedMessages}
              keyExtractor={(item) => item.id}
              renderItem={renderItem}
              inverted
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            />
          )}

          {isLoading && <TypingIndicator />}

          {!isFresh && suggestedReplies.length > 0 && !isLoading && (
            <QuickReplyChips
              replies={suggestedReplies}
              onPress={handleQuickReply}
              colors={colors}
            />
          )}

          <View style={[styles.inputBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <TextInput
              ref={inputRef}
              style={[
                styles.input,
                { color: colors.text },
              ]}
              value={inputText}
              onChangeText={setInputText}
              placeholder="Scrie-i lui Barista AI..."
              placeholderTextColor={colors.textMuted}
              multiline
              returnKeyType="send"
              onSubmitEditing={handleSend}
              blurOnSubmit={false}
              editable={!isLoading}
            />
            <Pressable
              style={({ pressed }) => [
                styles.sendButton,
                {
                  backgroundColor: inputText.trim() && !isLoading ? colors.primary : colors.surfaceAlt,
                },
                pressed && inputText.trim() && !isLoading && { transform: [{ scale: 0.94 }] },
              ]}
              onPress={handleSend}
              disabled={!inputText.trim() || isLoading}
              accessibilityLabel="Trimite mesajul"
              accessibilityRole="button"
            >
              <Ionicons
                name="arrow-up"
                size={20}
                color={!inputText.trim() || isLoading ? colors.textMuted : "#FFFFFF"}
              />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    flex: { flex: 1 },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm,
    },
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      flex: 1,
    },
    avatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: "#6F4E37",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 4,
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: "800",
      letterSpacing: -0.2,
    },
    statusRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: 2,
    },
    statusDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    statusText: {
      fontSize: 12,
      fontWeight: "500",
    },
    clearBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
    },
    divider: {
      height: 1,
      opacity: 0.5,
    },
    listContent: {
      paddingVertical: spacing.sm,
    },
    inputBar: {
      flexDirection: "row",
      alignItems: "flex-end",
      marginHorizontal: spacing.md,
      marginBottom: Platform.OS === "ios" ? spacing.sm : spacing.md,
      marginTop: spacing.xs,
      padding: 6,
      paddingLeft: 16,
      borderWidth: 1,
      borderRadius: radii.pill,
      gap: spacing.sm,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0 : 0.08,
      shadowRadius: 10,
      elevation: 2,
    },
    input: {
      flex: 1,
      paddingVertical: Platform.OS === "ios" ? 10 : 6,
      fontSize: 15,
      lineHeight: 20,
      maxHeight: 100,
    },
    sendButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: "center",
      justifyContent: "center",
    },
  });
}
