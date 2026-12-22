/**
 * Resume shown in the CRT. Replace the placeholder text with your own details.
 * Set `downloadHref` to an https URL (or a file in /public, such as
 * '/resume.pdf') to show a download link.
 */
export type ResumeSection = Readonly<{
  heading: string;
  items: readonly Readonly<{ title: string; meta?: string; detail?: string }>[];
}>;

export type ResumeContent = Readonly<{
  name: string;
  headline: string;
  status: 'placeholder' | 'final';
  sections: readonly ResumeSection[];
  downloadHref?: string;
}>;

export const resumeContent: ResumeContent = Object.freeze({
  name: 'Your Name',
  headline: 'Software developer',
  status: 'placeholder',
  sections: [
    {
      heading: 'Experience',
      items: [
        {
          title: 'Role title, Company',
          meta: 'Start – End',
          detail: 'Placeholder: a short summary of what you built and the impact it had.',
        },
      ],
    },
    {
      heading: 'Education',
      items: [{ title: 'Degree, School', meta: 'Year' }],
    },
    {
      heading: 'Skills',
      items: [{ title: 'Placeholder: list your main languages, frameworks and tools.' }],
    },
  ],
});
