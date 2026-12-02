import { ExternalLink } from 'lucide-react';
import { normalizePollReferenceUrl } from './pollValidation';

interface PollReferenceLinkProps {
  option: string;
  url?: string;
}

/**
 * Renders a validated option link that opens independently and cannot access its opener.
 * @param props - Option label and optional external URL.
 * @returns A secure external-link badge, or nothing when absent or invalid.
 */
const PollReferenceLink = ({ option, url = '' }: PollReferenceLinkProps) => {
  const referenceUrl = normalizePollReferenceUrl(url).url;
  if (!referenceUrl) return null;

  return (
    <a
      href={referenceUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open reference link for ${option}`}
      data-cy="poll-option-reference"
      className="inline-flex min-h-9 items-center gap-2 rounded-full bg-secondary-container px-3 text-label text-on-secondary-container hover:bg-secondary-container/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <ExternalLink aria-hidden size={16} />
      <span>Reference</span>
    </a>
  );
};

export default PollReferenceLink;
