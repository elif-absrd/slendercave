import {
  err,
  isRecord,
  ok,
  validateContentStatus,
  validateNonEmptyString,
  validateNonEmptyStringArray,
  validationIssue,
  type ContentStatus,
  type ValidationIssue,
  type ValidationResult,
} from '../../shared/model';

export type SkillGroup = Readonly<{
  id: string;
  heading: string;
  skills: readonly string[];
}>;

export type ProfileContent = Readonly<{
  about: Readonly<{
    id: 'about';
    status: ContentStatus;
    heading: string;
    body: readonly string[];
  }>;
  skills: Readonly<{
    id: 'skills';
    status: ContentStatus;
    heading: string;
    groups: readonly SkillGroup[];
  }>;
}>;

const validateSkillGroups = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<readonly SkillGroup[]> => {
  if (!Array.isArray(value)) {
    return err([validationIssue('expected-array', path, 'Skill groups must be an array.', value)]);
  }

  const groups: SkillGroup[] = [];
  const issues: ValidationIssue[] = [];
  const identifiers = new Set<string>();

  value.forEach((candidate, index) => {
    const groupPath = [...path, index];
    if (!isRecord(candidate)) {
      issues.push(validationIssue('expected-object', groupPath, 'Skill group must be an object.', candidate));
      return;
    }

    const id = validateNonEmptyString(candidate.id, [...groupPath, 'id']);
    const heading = validateNonEmptyString(candidate.heading, [...groupPath, 'heading']);
    const skills = validateNonEmptyStringArray(candidate.skills, [...groupPath, 'skills']);

    for (const result of [id, heading, skills]) {
      if (!result.ok) issues.push(...result.error);
    }

    if (!id.ok || !heading.ok || !skills.ok) return;
    if (identifiers.has(id.value)) {
      issues.push(validationIssue('duplicate-identifier', [...groupPath, 'id'], 'Skill group identifiers must be unique.', id.value));
      return;
    }

    identifiers.add(id.value);
    groups.push(Object.freeze({ id: id.value, heading: heading.value, skills: skills.value }));
  });

  return issues.length > 0 ? err(issues) : ok(Object.freeze(groups));
};

export const validateProfileContent = (value: unknown): ValidationResult<ProfileContent> => {
  if (!isRecord(value) || !isRecord(value.about) || !isRecord(value.skills)) {
    return err([
      validationIssue('invalid-profile-content', ['profile'], 'Profile content must contain About and Skills records.', value),
    ]);
  }

  const issues: ValidationIssue[] = [];
  const aboutId = value.about.id === 'about'
    ? ok<'about'>('about')
    : err([validationIssue('invalid-section-identifier', ['profile', 'about', 'id'], 'About content must retain the about identifier.', value.about.id)]);
  const aboutStatus = validateContentStatus(value.about.status, ['profile', 'about', 'status']);
  const aboutHeading = validateNonEmptyString(value.about.heading, ['profile', 'about', 'heading']);
  const aboutBody = validateNonEmptyStringArray(value.about.body, ['profile', 'about', 'body']);
  const skillsId = value.skills.id === 'skills'
    ? ok<'skills'>('skills')
    : err([validationIssue('invalid-section-identifier', ['profile', 'skills', 'id'], 'Skills content must retain the skills identifier.', value.skills.id)]);
  const skillsStatus = validateContentStatus(value.skills.status, ['profile', 'skills', 'status']);
  const skillsHeading = validateNonEmptyString(value.skills.heading, ['profile', 'skills', 'heading']);
  const groups = validateSkillGroups(value.skills.groups, ['profile', 'skills', 'groups']);

  for (const result of [aboutId, aboutStatus, aboutHeading, aboutBody, skillsId, skillsStatus, skillsHeading, groups]) {
    if (!result.ok) issues.push(...result.error);
  }

  if (
    issues.length > 0 || !aboutId.ok || !aboutStatus.ok || !aboutHeading.ok || !aboutBody.ok ||
    !skillsId.ok || !skillsStatus.ok || !skillsHeading.ok || !groups.ok
  ) {
    return err(issues);
  }

  return ok(Object.freeze({
    about: Object.freeze({ id: aboutId.value, status: aboutStatus.value, heading: aboutHeading.value, body: aboutBody.value }),
    skills: Object.freeze({ id: skillsId.value, status: skillsStatus.value, heading: skillsHeading.value, groups: groups.value }),
  }));
};

const validation = validateProfileContent({
  about: {
    id: 'about',
    status: 'placeholder',
    heading: 'About',
    body: ['Placeholder: biography and professional background are being prepared.'],
  },
  skills: {
    id: 'skills',
    status: 'placeholder',
    heading: 'Skills',
    groups: [{
      id: 'skills-placeholder',
      heading: 'Skills in preparation',
      skills: ['Placeholder: skills and competency details are being prepared.'],
    }],
  },
});

if (!validation.ok) throw new Error(`Invalid profile registry: ${JSON.stringify(validation.error)}`);

export const profileRegistry: ProfileContent = validation.value;
