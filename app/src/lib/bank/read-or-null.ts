export async function readOrNull<T>(scope: string, label: string, read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    console.error(`[${scope}] Không đọc được ${label}:`, error instanceof Error ? error.name : 'Error');
    return null;
  }
}
