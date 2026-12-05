export type Entry = {
  row_index: number;
  name: string;
  email: string;
  graduating_class: string;
  discord_username: string;
  student_id: string;
  notes: string;
  discord_user_id: string;
  background_color: string | null;
};

export type Profile = {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string;
  avatar_decoration: string | null;
  created_at: string | null;
  joined_at: string | null;
  raw_status: string;
  desktop_status: string | null;
  mobile_status: string | null;
  web_status: string | null;
  roles: string[];
  existing_class_role: string | null;
};

export type SheetResult = { rows: Record<string, unknown>[]; match_count: number; last_modified_iso: string; total_rows: number };
export type SearchResult = { results: Record<string, SheetResult>; query: string; total_matches?: number; total_database_rows: number };
export type SheetFile = { sheetId: string; gid: string; sheetName: string; spreadsheetName: string; uploadedAt: string };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

async function call<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== "/login" && path !== "/me") onUnauthorized();
    throw new ApiError(res.status, typeof data.detail === "string" ? data.detail : "Request failed");
  }
  return data as T;
}

export type ClassRole = { name: string; role_id: string };
export type DiscordRole = { id: string; name: string };
export type Brand = { name: string; icon: string };

type Ok = { success: boolean; message?: string; error?: string };

export const api = {
  config: () => call<{ google_client_id: string; sheet_url: string | null }>("GET", "/config"),
  brand: () => call<Brand>("GET", "/brand"),
  setBrand: (brand: Brand) => call<Brand>("POST", "/brand", brand),
  classRoles: () => call<{ roles: ClassRole[]; discord_roles: DiscordRole[] }>("GET", "/class-roles"),
  setClassRoles: (roles: ClassRole[]) => call<{ roles: ClassRole[] }>("POST", "/class-roles", { roles }),
  me: () => call<{ email: string }>("GET", "/me"),
  login: (credential: string) => call<{ email: string }>("POST", "/login", { credential }),
  logout: () => call<Ok>("POST", "/logout"),
  entries: () => call<{ entries: Entry[] }>("GET", "/student-entries"),
  search: (q: string) => call<SearchResult>("POST", `/search?q=${encodeURIComponent(q)}`),
  setColor: (row_index: number, color_hex: string, discord_user_id?: string) =>
    call<Ok>("POST", "/update-entry-color", { row_index, color_hex, ...(discord_user_id ? { discord_user_id } : {}) }),
  setNotes: (row_index: number, notes_text: string) => call<Ok>("POST", "/update-entry-notes", { row_index, notes_text }),
  setUsername: (row_index: number, discord_username: string) =>
    call<Ok>("POST", "/update-entry-discord-username", { row_index, discord_username }),
  profile: (discord_username: string, signal?: AbortSignal) =>
    call<Ok & { profile?: Profile }>("POST", "/discord/user-profile", { discord_username }, signal),
  assignRole: (user_id: string, role_name: string, send_welcome_msg: boolean) =>
    call<Ok>("POST", "/discord/assign-role", { user_id, role_name, send_welcome_msg }),
  roles: () => call<{ emails: string[] }>("GET", "/roles"),
  addRole: (email: string) => call<Ok>("POST", "/roles", { email }),
  removeRole: (email: string) => call<Ok>("DELETE", "/roles", { email }),
  sheets: () => call<{ sheetFiles: Record<string, SheetFile>; rows: number }>("GET", "/sheet-manifest"),
  linkSheet: (sheet_url: string) => call<Ok & { filename: string }>("POST", "/link-sheet", { sheet_url }),
  deleteSheet: (filename: string) => call<Ok>("DELETE", "/delete-sheet", { filename }),
  renameSheet: (filename: string, newName: string) => call<Ok>("POST", "/rename-sheet", { filename, newName }),
};
