import { space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from './app-text';
import { Button } from './button';
import { Icon } from './icon';
import { LogoGrid } from './logo-grid';

type MessageStateProps = {
  readonly title: string;
  /** `null` for a message that needs no second line. */
  readonly body: string | null;
  readonly action?: { readonly label: string; readonly onPress: () => void } | undefined;
};

const MessageState = ({
  title,
  body,
  action,
  isSuccess = false,
}: MessageStateProps & { readonly isSuccess?: boolean }) => (
  <View style={styles.state}>
    {isSuccess ? <Icon name="check" size={56} tone="success" /> : <LogoGrid size={56} />}
    <View style={styles.words}>
      <AppText variant="title2" accessibilityRole="header" style={styles.centered}>
        {title}
      </AppText>
      {body !== null && (
        <AppText tone="text3" style={styles.centered}>
          {body}
        </AppText>
      )}
    </View>
    {action && <Button variant="secondary" label={action.label} onPress={action.onPress} />}
  </View>
);

export const EmptyState = ({ title, body, action }: Partial<MessageStateProps>) => {
  const { t } = useTranslation();
  return (
    <MessageState
      title={title ?? t('states.emptyTitle')}
      body={body ?? t('states.emptyBody')}
      action={action}
    />
  );
};

/** After something was sent. Pass the words when the default does not say enough. */
export const SuccessState = ({ title, body, action }: Partial<MessageStateProps>) => {
  const { t } = useTranslation();
  return (
    <MessageState
      title={title ?? t('states.sentTitle')}
      body={body ?? t('states.sentBody')}
      action={action}
      isSuccess
    />
  );
};

export const ErrorState = ({ onRetry }: { readonly onRetry: () => void }) => {
  const { t } = useTranslation();
  return (
    <MessageState
      title={t('states.errorTitle')}
      body={t('states.errorBody')}
      action={{ label: t('actions.retry'), onPress: onRetry }}
    />
  );
};

const styles = StyleSheet.create({
  state: { alignItems: 'center', gap: space[6], paddingVertical: space[10] },
  words: { gap: space[2] },
  centered: { textAlign: 'center' },
});
