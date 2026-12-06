import { Page, Heading, EmptyState } from '@/src/components/ui';
import { Text } from 'react-native';
import { colors } from '@/src/theme';
export function PlaceholderScreen({ title, subtitle }: { title: string; subtitle: string }) { return <Page><Heading title={title}/><Text style={{ color: colors.muted, marginBottom: 20 }}>{subtitle}</Text><EmptyState title="Coming in a future stage" detail="This destination is ready for future FORGE features. No personal data or activity is recorded yet." /></Page>; }
