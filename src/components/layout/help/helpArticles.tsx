import type { LucideIcon } from "lucide-react";
import { BookOpen, Download, KeyRound, LifeBuoy } from "lucide-react";
import type React from "react";

/** A help article shown in the Settings sidebar. */
export interface HelpArticle {
  id: string;
  title: string;
  icon: LucideIcon;
  content: React.ReactNode;
}

const Steps: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ol className="list-decimal list-outside ms-5 space-y-2 text-base-content/80">{children}</ol>
);

const Code: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <code className="rounded bg-base-300 px-1 font-mono text-[0.9em]">{children}</code>
);

/**
 * Help for the OPDS catalog flow, in the order a new user meets it:
 * connect, sign in, download, and fix what goes wrong.
 */
export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: "connect",
    title: "Connect to a catalog",
    icon: BookOpen,
    content: (
      <div className="space-y-4">
        <p>
          ShelfSync works with any OPDS catalog: a home server such as Calibre-Web, Kavita, Komga,
          or Grimmory, or a public catalog such as Project Gutenberg.
        </p>
        <Steps>
          <li>
            Paste the catalog's OPDS address into <strong>Catalog URL</strong>. It usually ends in{" "}
            <Code>/opds</Code> and is listed in your server's settings.
          </li>
          <li>Add a username and password if the catalog requires them.</li>
          <li>
            Select <strong>Connect</strong>. Use <strong>Save catalog</strong> to reconnect later
            with one tap.
          </li>
        </Steps>
      </div>
    ),
  },
  {
    id: "credentials",
    title: "How passwords are kept",
    icon: KeyRound,
    content: (
      <div className="space-y-4">
        <p>Credentials are only sent to the catalog you entered them for.</p>
        <ul className="list-disc list-outside ms-5 space-y-2 text-base-content/80">
          <li>
            <strong>Android:</strong> passwords are encrypted with a key held in the Android
            Keystore, so saved catalogs reconnect without asking again.
          </li>
          <li>
            <strong>Desktop:</strong> passwords stay in memory and are forgotten when ShelfSync
            closes. Saved catalogs ask for the password once per session.
          </li>
        </ul>
        <p>Removing a saved catalog also removes its stored password.</p>
      </div>
    ),
  },
  {
    id: "downloads",
    title: "Downloads and your library",
    icon: Download,
    content: (
      <div className="space-y-4">
        <p>
          Pick a format on a publication and select <strong>Download</strong>. ShelfSync supports
          EPUB and PDF, and checks each file is complete and readable before adding it to your
          library.
        </p>
        <ul className="list-disc list-outside ms-5 space-y-2 text-base-content/80">
          <li>Several books can download at once; each has its own progress and cancel.</li>
          <li>
            When the catalog publishes a newer edition, the older copy is marked{" "}
            <strong>superseded</strong>. It stays until you delete it.
          </li>
          <li>
            ShelfSync never deletes books on its own. Open downloaded books in a reading app such as
            Leafline.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: "troubleshooting",
    title: "Troubleshooting",
    icon: LifeBuoy,
    content: (
      <div className="space-y-4">
        <dl className="space-y-3">
          <div>
            <dt className="font-semibold">"Unauthorized" or 401</dt>
            <dd className="text-base-content/80">
              The username or password is wrong, or the catalog needs credentials you left blank.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">"Not found" or 404</dt>
            <dd className="text-base-content/80">
              The address is not an OPDS feed. Check the path your server documents, often{" "}
              <Code>/opds</Code> or <Code>/opds/v1.2/catalog</Code>.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Cannot reach the server</dt>
            <dd className="text-base-content/80">
              Make sure this device is on the same network as a home server, or that the server is
              reachable over the internet, and that the address uses the right port.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">A download failed</dt>
            <dd className="text-base-content/80">
              Select <strong>Retry</strong> on the publication. A download stops if the server sends
              nothing for a minute, or if the file is not a valid EPUB or PDF.
            </dd>
          </div>
        </dl>
      </div>
    ),
  },
];
