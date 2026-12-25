/**
 * Resume shown in the CRT. Replace the placeholder text with your own details.
 * Set `downloadHref` to an https URL (or a file in /public, such as
 * '/resume.pdf') to show a download link.
 */
export type ResumeItem = Readonly<{
  title: string;
  meta?: string;
  detail?: string;
  points?: readonly string[];
}>;

export type ResumeSection = Readonly<{
  heading: string;
  items: readonly ResumeItem[];
}>;

/** A profile link shown as an icon in the resume's top-right corner. */
export type ResumeSocial = Readonly<{
  kind: 'github' | 'linkedin' | 'email';
  label: string;
  href: string;
}>;

export type ResumeContent = Readonly<{
  name: string;
  headline: string;
  status: 'placeholder' | 'final';
  socials?: readonly ResumeSocial[];
  sections: readonly ResumeSection[];
  downloadHref?: string;
}>;

export const resumeContent: ResumeContent = Object.freeze<ResumeContent>({
  name: 'Vinay Lunawat',
  headline: 'Software developer · backend and full-stack web',
  status: 'final',
  socials: [
    { kind: 'github', label: 'GitHub', href: 'https://github.com/elif-absrd' },
    { kind: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/vinay-lunawat-944a93287/' },
    { kind: 'email', label: 'Email', href: 'mailto:lunawatvinay8@gmail.com' },
  ],
  sections: [
    {
      heading: 'Technical Skills',
      items: [
        { title: 'Languages', detail: 'Python, C, JavaScript, TypeScript, SQL, Rust' },
        { title: 'Backend & APIs', detail: 'Node.js, REST APIs, WebSockets, Flask' },
        { title: 'Web', detail: 'React, Tailwind CSS' },
        { title: 'Databases & Cloud', detail: 'MySQL, MongoDB, SQLite, AWS, Firebase' },
        { title: 'Tools & Automation', detail: 'Git, GitHub Actions, Docker, Linux' },
      ],
    },
    {
      heading: 'Experience',
      items: [
        {
          title: 'Software Development Intern, Solviser',
          meta: 'Sep 2025 – Dec 2025',
          points: [
            'Developed backend functionality for the company’s e-commerce platform: REST APIs, server-side logic, database queries and external API integrations.',
            'Integrated AWS S3 for application file storage and retrieval, handling media assets and supporting backend workflows.',
            'Debugged backend and integration issues and deployed production features to the company’s live e-commerce website.',
          ],
        },
        {
          title: 'Software Development Intern, AIC-JKLU',
          meta: 'May 2025 – Aug 2025',
          points: [
            'Built a full-stack web application from scratch with a development team, working on the frontend, backend, APIs and database.',
            'Implemented application features, integrated backend components, debugged issues and delivered functionality throughout the development lifecycle.',
          ],
        },
      ],
    },
    {
      heading: 'Leadership & Activities',
      items: [
        {
          title: 'Youth Leader, The YP Foundation',
          meta: 'Sep 2024 – Jun 2025',
          points: [
            'Worked with the foundation to engage youth and community members in conversations about gender-based discrimination, facilitating dialogue and promoting awareness of gender equality and social justice.',
          ],
        },
      ],
    },
  ],
});
