import React, { useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, ThemeColors, spacing, radii } from "../../lib/theme";
import { useChat } from "../../lib/use-chat";
import { ChatMessage } from "../../lib/chat-types";
import ChatBubble from "../../components/chat/ChatBubble";
import TypingIndicator from "../../components/chat/TypingIndicator";
import QuickReplyChips from "../../components/chat/QuickReplyChips";

export default function AIScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { messages, isLoading, suggestedReplies, sendMessage, clearChat } = useChat();
  const [inputText, setInputText] = useState("");
  const inputRef = useRef<TextInput>(null);

  function handleSend() {
    const text = inputText.trim();
    if (!text || isLoading) return;
    setInputText("");
    sendMessage(text);
  }

  function handleQuickReply(reply: string) {
    setInputText("");
    sendMessage(reply);
  }

  function handleProductSelect(productName: string) {
    sendMessage(`Vreau să adaug ${productName} în coș`);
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
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        <View style={styles.flex}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Ionicons name="sparkles" size={20} color={colors.primary} />
              <Text style={styles.headerTitle}>Barista AI</Text>
            </View>
            <TouchableOpacity onPress={clearChat} activeOpacity={0.7}>
              <Text style={styles.clearText}>Șterge</Text>
            </TouchableOpacity>
          </View>

          {/* Divider */}
          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          {/* Messages */}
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

          {/* Typing Indicator */}
          {isLoading && <TypingIndicator />}

          {/* Quick Reply Chips */}
          {suggestedReplies.length > 0 && !isLoading && (
            <QuickReplyChips
              replies={suggestedReplies}
              onPress={handleQuickReply}
              colors={colors}
            />
          )}

          {/* Input Bar */}
          <View style={[styles.inputBar, { borderTopColor: colors.border }]}>
            <TextInput
              ref={inputRef}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={inputText}
              onChangeText={setInputText}
              placeholder="Scrie un mesaj..."
              placeholderTextColor={colors.textMuted}
              multiline
              returnKeyType="send"
              onSubmitEditing={handleSend}
              blurOnSubmit={false}
              editable={!isLoading}
            />
            <TouchableOpacity
              style={styles.sendButton}
              onPress={handleSend}
              disabled={!inputText.trim() || isLoading}
              activeOpacity={0.7}
            >
              <Ionicons
                name="send"
                size={22}
                color={!inputText.trim() || isLoading ? colors.textMuted : colors.primary}
              />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    flex: {
      flex: 1,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
    },
    clearText: {
      fontSize: 14,
      color: colors.textMuted,
    },
    divider: {
      height: 1,
    },
    listContent: {
      paddingVertical: spacing.sm,
    },
    inputBar: {
      flexDirection: "row",
      alignItems: "flex-end",
      padding: spacing.sm,
      borderTopWidth: 1,
      gap: spacing.sm,
    },
    input: {
      flex: 1,
      borderWidth: 1,
      borderRadius: radii.xl,
      paddingHorizontal: spacing.md,
      paddingVertical: 10,
      fontSize: 15,
      lineHeight: 20,
      maxHeight: 100,
    },
    sendButton: {
      padding: spacing.sm,
      justifyContent: "center",
      alignItems: "center",
    },
  });
}
