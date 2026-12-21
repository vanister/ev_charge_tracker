export function generateId(generator: Crypto = crypto): string {
  const id = generator.randomUUID();

  return id;
}
