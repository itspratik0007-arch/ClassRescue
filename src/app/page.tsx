import { CommandCentreShell } from '@/components/CommandCentreShell';
import { loadSystemState } from '@/lib/db/repository';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const initialState = await loadSystemState();
  return <CommandCentreShell initialState={initialState} />;
}
