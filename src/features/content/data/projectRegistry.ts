import {
  createHttpsUrl,
  createIdentifier,
  err,
  isRecord,
  ok,
  validateContentStatus,
  validateNonEmptyString,
  validateNonEmptyStringArray,
  validationIssue,
  type ContentStatus,
  type HttpsUrl,
  type Identifier,
  type ValidationIssue,
  type ValidationResult,
} from '../../shared/model';

export type ProjectId = Identifier<'Project'>;

export type ProjectLink = Readonly<{ label: string; href: HttpsUrl }>;

export type ProjectEntry = Readonly<{
  id: ProjectId;
  status: ContentStatus;
  title: string;
  summary: string;
  technologies: readonly string[];
  links: readonly ProjectLink[];
}>;

const validateProjectLinks = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<readonly ProjectLink[]> => {
  if (!Array.isArray(value)) {
    return err([validationIssue('expected-array', path, 'Project links must be an array.', value)]);
  }

  const links: ProjectLink[] = [];
  const issues: ValidationIssue[] = [];

  value.forEach((candidate, index) => {
    const linkPath = [...path, index];
    if (!isRecord(candidate)) {
      issues.push(validationIssue('expected-object', linkPath, 'Project link must be an object.', candidate));
      return;
    }

    const label = validateNonEmptyString(candidate.label, [...linkPath, 'label']);
    const href = createHttpsUrl(candidate.href, [...linkPath, 'href']);
    if (!label.ok) issues.push(...label.error);
    if (!href.ok) issues.push(...href.error);
    if (label.ok && href.ok) links.push(Object.freeze({ label: label.value, href: href.value }));
  });

  return issues.length > 0 ? err(issues) : ok(Object.freeze(links));
};

const validateProjectEntry = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<ProjectEntry> => {
  if (!isRecord(value)) {
    return err([validationIssue('expected-object', path, 'Project entry must be an object.', value)]);
  }

  const id = typeof value.id === 'string'
    ? createIdentifier(value.id, 'Project', [...path, 'id'])
    : err([validationIssue('empty-identifier', [...path, 'id'], 'Project identifier must be a nonempty string.', value.id)]);
  const status = validateContentStatus(value.status, [...path, 'status']);
  const title = validateNonEmptyString(value.title, [...path, 'title']);
  const summary = validateNonEmptyString(value.summary, [...path, 'summary']);
  const technologies = validateNonEmptyStringArray(value.technologies, [...path, 'technologies']);
  const links = validateProjectLinks(value.links, [...path, 'links']);
  const issues: ValidationIssue[] = [];

  for (const result of [id, status, title, summary, technologies, links]) {
    if (!result.ok) issues.push(...result.error);
  }

  if (issues.length > 0 || !id.ok || !status.ok || !title.ok || !summary.ok || !technologies.ok || !links.ok) return err(issues);

  return ok(Object.freeze({
    id: id.value,
    status: status.value,
    title: title.value,
    summary: summary.value,
    technologies: technologies.value,
    links: links.value,
  }));
};

export const validateProjectRegistry = (value: unknown): ValidationResult<readonly ProjectEntry[]> => {
  if (!Array.isArray(value)) {
    return err([validationIssue('expected-array', ['projects'], 'Project registry must be an array.', value)]);
  }

  const entries: ProjectEntry[] = [];
  const issues: ValidationIssue[] = [];
  const identifiers = new Set<string>();

  value.forEach((candidate, index) => {
    const result = validateProjectEntry(candidate, ['projects', index]);
    if (!result.ok) {
      issues.push(...result.error);
      return;
    }
    if (identifiers.has(result.value.id)) {
      issues.push(validationIssue('duplicate-identifier', ['projects', index, 'id'], 'Project identifiers must be unique.', result.value.id));
      return;
    }
    identifiers.add(result.value.id);
    entries.push(result.value);
  });

  return issues.length > 0 ? err(issues) : ok(Object.freeze(entries));
};

export const PLACEHOLDER_PROJECT_ID = 'project-placeholder' as const;

const validation = validateProjectRegistry([{
  id: PLACEHOLDER_PROJECT_ID,
  status: 'placeholder',
  title: 'Project details in preparation',
  summary: 'Placeholder: project details and destination links are being prepared.',
  technologies: ['Placeholder: technology list is being prepared.'],
  links: [],
}]);

if (!validation.ok) throw new Error(`Invalid project registry: ${JSON.stringify(validation.error)}`);

export const projectRegistry: readonly ProjectEntry[] = validation.value;
