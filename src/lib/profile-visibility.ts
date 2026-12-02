export const PRIVATE_PROFILE_VISIBILITY = {
  display_name: false,
  occupation: false,
  interests: false,
  skills: false,
  bio: false,
} as const;

export type ProfileVisibility = Record<keyof typeof PRIVATE_PROFILE_VISIBILITY, boolean>;

export type ProfileDetails = {
  full_name: string;
  occupation: string | null;
  interests: string[];
  skills: string[];
  bio: string;
};

export type PublicProfileField = {
  key: keyof ProfileVisibility;
  label: string;
  value: string;
};

export function normalizeProfileVisibility(value: unknown): ProfileVisibility {
  const record = typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};

  return {
    display_name: record["display_name"] === true,
    occupation: record["occupation"] === true,
    interests: record["interests"] === true,
    skills: record["skills"] === true,
    bio: record["bio"] === true,
  };
}

export function parseProfileList(value: string): string[] {
  return [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))];
}

export function buildPublicProfilePreview(
  profile: ProfileDetails,
  visibility: ProfileVisibility,
): PublicProfileField[] {
  const fields: PublicProfileField[] = [];
  const displayName = profile.full_name.trim();
  const occupation = profile.occupation?.trim() ?? "";
  const interests = profile.interests.map((item) => item.trim()).filter(Boolean).join(", ");
  const skills = profile.skills.map((item) => item.trim()).filter(Boolean).join(", ");
  const bio = profile.bio.trim();

  if (visibility.display_name && displayName) fields.push({ key: "display_name", label: "Display name", value: displayName });
  if (visibility.occupation && occupation) fields.push({ key: "occupation", label: "Role or occupation", value: occupation });
  if (visibility.interests && interests) fields.push({ key: "interests", label: "Interests", value: interests });
  if (visibility.skills && skills) fields.push({ key: "skills", label: "Skills", value: skills });
  if (visibility.bio && bio) fields.push({ key: "bio", label: "Bio", value: bio });

  return fields;
}