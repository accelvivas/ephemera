export function getValidTicketId(value: string | string[] | undefined) {
  const id = Array.isArray(value) ? value[0] : value;

  if (!id || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id)) {
    return null;
  }

  return id;
}
