import {
  profileRegistry,
  type ProfileContent,
} from '../data/profileRegistry';
import { InSceneContentSurface } from './InSceneContentSurface';

export type CharacterContentDialogProps = Readonly<{
  content?: ProfileContent;
  onRequestClose: () => void;
}>;

export function CharacterContentDialog({
  content = profileRegistry,
  onRequestClose,
}: CharacterContentDialogProps) {
  const aboutHeadingId = `profile-${content.about.id}-heading`;
  const skillsHeadingId = `profile-${content.skills.id}-heading`;

  return (
    <InSceneContentSurface
      title="About and Skills"
      titleId="character-content-title"
      onRequestClose={onRequestClose}
    >
      <div className="profile-content">
        <section
          className="profile-content__section"
          aria-labelledby={aboutHeadingId}
          data-content-status={content.about.status}
        >
          <h3 id={aboutHeadingId}>{content.about.heading}</h3>
          {content.about.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>

        <section
          className="profile-content__section"
          aria-labelledby={skillsHeadingId}
          data-content-status={content.skills.status}
        >
          <h3 id={skillsHeadingId}>{content.skills.heading}</h3>
          {content.skills.groups.map((group) => (
            <section
              key={group.id}
              className="profile-content__skill-group"
              aria-labelledby={`profile-skill-group-${group.id}`}
            >
              <h4 id={`profile-skill-group-${group.id}`}>{group.heading}</h4>
              <ul>
                {group.skills.map((skill) => (
                  <li key={skill}>{skill}</li>
                ))}
              </ul>
            </section>
          ))}
        </section>
      </div>
    </InSceneContentSurface>
  );
}
