/**
 * Projects shown in the CRT computer's Projects app.
 *
 * To add a project, add an entry below. `slug` becomes its address,
 * /projects/<slug>, so use lowercase letters, digits and dashes. Links must
 * start with https://. Without `repoHref` the GitHub button is shown greyed
 * out as "coming soon".
 *
 * A project page is a list of sections; each section is a heading and a few
 * blocks (text, lists, tables, a step diagram, a short looping clip...). Only use the
 * blocks that say something about that project.
 */

import nocArchitecturePosterUrl from '../../../assets/projects/noc/architecture-poster.webp';
import nocArchitectureVideoUrl from '../../../assets/projects/noc/architecture.mp4';

export type ProjectIcon = 'cube' | 'gamepad' | 'globe' | 'terminal' | 'chart' | 'bolt';

/** A big number with what it measures and where it comes from. */
export type ProjectStat = Readonly<{ value: string; label: string; note?: string }>;

export type ProjectStep = Readonly<{
  title: string;
  detail?: string;
  /** Interchangeable parts at this step, such as two encoders. */
  options?: readonly string[];
}>;

export type BenchmarkMetric = Readonly<{
  label: string;
  unit: string;
  better: 'lower' | 'higher';
  /** One value per model, in the order of `models`. */
  values: readonly number[];
  decimals?: number;
}>;

export type ProjectBlock =
  | Readonly<{ kind: 'text'; text: string }>
  | Readonly<{ kind: 'list'; items: readonly string[] }>
  | Readonly<{ kind: 'steps'; label: string; steps: readonly ProjectStep[]; caption?: string }>
  | Readonly<{ kind: 'timeline'; items: readonly Readonly<{ title: string; detail: string }>[] }>
  | Readonly<{
      kind: 'table';
      label: string;
      columns: readonly string[];
      rows: readonly (readonly string[])[];
      caption?: string;
    }>
  | Readonly<{
      kind: 'benchmark';
      label: string;
      models: readonly string[];
      metrics: readonly BenchmarkMetric[];
      caption?: string;
    }>
  | Readonly<{ kind: 'attention-masks'; caption: string }>
  | Readonly<{
      kind: 'video';
      src: string;
      poster: string;
      /** What the clip shows, for screen readers. */
      description: string;
      width: number;
      height: number;
      caption?: string;
    }>
  | Readonly<{ kind: 'code'; label: string; code: string; caption?: string }>;

export type ProjectSection = Readonly<{ heading: string; blocks: readonly ProjectBlock[] }>;

export type ComputerProject = Readonly<{
  slug: string;
  title: string;
  /** One line shown under the title in the list. */
  tagline: string;
  /** Short technical line above the title, such as the main stack. */
  context: string;
  /** The problem in one or two plain sentences, shown first. */
  problem: string;
  /** What was built, right after the problem. */
  summary: string;
  icon: ProjectIcon;
  tags: readonly string[];
  stats?: readonly ProjectStat[];
  sections: readonly ProjectSection[];
  technologies: readonly string[];
  repoHref?: string;
}>;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Checks the entries once at startup so a typo fails loudly instead of breaking a page. */
export const validateComputerProjects = (
  projects: readonly ComputerProject[],
): readonly ComputerProject[] => {
  const slugs = new Set<string>();
  for (const project of projects) {
    if (!SLUG_PATTERN.test(project.slug)) {
      throw new Error(`Project slug "${project.slug}" must use lowercase letters, digits and dashes.`);
    }
    if (slugs.has(project.slug)) throw new Error(`Project slug "${project.slug}" is used twice.`);
    slugs.add(project.slug);
    if (project.repoHref !== undefined && !project.repoHref.startsWith('https://')) {
      throw new Error(`Project "${project.slug}" repoHref must start with https://.`);
    }
    for (const block of project.sections.flatMap((section) => section.blocks)) {
      if (block.kind === 'benchmark' && block.metrics.some((metric) => metric.values.length !== block.models.length)) {
        throw new Error(`Project "${project.slug}" benchmark needs one value per model.`);
      }
      if (block.kind === 'table' && block.rows.some((row) => row.length !== block.columns.length)) {
        throw new Error(`Project "${project.slug}" table "${block.label}" needs one cell per column.`);
      }
    }
  }
  return Object.freeze([...projects]);
};

const GITHUB = 'https://github.com/elif-absrd';

export const computerProjects: readonly ComputerProject[] = validateComputerProjects([
  {
    slug: 'noc-csoc',
    title: 'NOC/CSOC Video Stream Monitoring',
    tagline: 'Live HLS streaming with admin-approved access, logged to Elasticsearch and charted in Kibana and Grafana.',
    context: 'Live streaming · Node.js · Elastic Stack',
    problem:
      'Watching live video, controlling who can see it and checking whether the stream is healthy usually takes three separate tools.',
    summary:
      'One web dashboard covers all three: live video over HLS, client accounts that an admin approves, and stream events indexed in Elasticsearch and charted in Kibana and Grafana.',
    icon: 'globe',
    tags: ['Video streaming', 'Observability', 'Backend'],
    stats: [
      { value: '~2 s', label: 'streaming latency', note: 'stable HLS playback' },
      { value: '6', label: 'video panes', note: 'all showing one HLS feed for now' },
    ],
    sections: [
      {
        heading: 'Architecture',
        blocks: [
          {
            kind: 'video',
            src: nocArchitectureVideoUrl,
            poster: nocArchitecturePosterUrl,
            description:
              'Animated data flow. RTMP input goes to Node Media Server, then FFmpeg, which produces an HLS playlist and segments. Express serves them to a browser player with six panes. Node Media Server sends infrastructure metrics to Prometheus, shown in Grafana. FFprobe metrics and stream events go to Elasticsearch, shown in Kibana.',
            width: 1280,
            height: 520,
          },
          {
            kind: 'text',
            text: 'Video takes one path, from the RTMP input to the browser. Two monitoring paths run beside it: Prometheus collects infrastructure metrics for Grafana, and stream events and FFprobe metrics go to Elasticsearch for Kibana.',
          },
        ],
      },
      {
        heading: 'Streaming pipeline',
        blocks: [
          {
            kind: 'list',
            items: [
              'Node Media Server receives the RTMP stream and FFmpeg turns it into HLS: a .m3u8 playlist and short .ts segments.',
              'Express serves the playlist and segments at /live/stream/index.m3u8 for playback in the browser.',
              'Stream events, such as a stream starting, are written to Elasticsearch with their stream id and path.',
              'FFprobe reads metrics such as bitrate and FPS from the stream so they are stored with the events.',
            ],
          },
          {
            kind: 'code',
            label: 'An event in the streaming_logs index',
            code: `{
  "_index": "streaming_logs",
  "_source": {
    "timestamp": "2025-03-21T11:59:22.574Z",
    "event": "stream_started",
    "stream_id": "KW4FLPY8",
    "path": "/live/stream",
    "args": {}
  }
}`,
          },
          {
            kind: 'code',
            label: 'Backend log (trimmed)',
            code: `Request for: /live/stream/index937.ts
Request for: /live/stream/index937.ts
Request for: /approve-client
Request for: /pending-clients
Request for: /login`,
            caption: 'The player fetching HLS segments while an admin approves a pending client.',
          },
        ],
      },
      {
        heading: 'Access control',
        blocks: [
          {
            kind: 'list',
            items: [
              'JWT authentication with separate admin and client roles and interfaces.',
              'Passwords hashed with bcrypt.',
              'New clients register as pending, and an admin approves or rejects each one.',
            ],
          },
        ],
      },
      {
        heading: 'Monitoring',
        blocks: [
          {
            kind: 'text',
            text: 'Kibana charts the stream metrics over time, such as median bitrate, throughput and FPS, and any time range can be picked to see how they change.',
          },
          {
            kind: 'table',
            label: 'Fields recorded per event',
            columns: ['Area', 'Fields'],
            rows: [
              ['Stream', 'bitrate, throughput, bandwidth, FPS'],
              ['Quality', 'latency, jitter, packet loss'],
              ['Video', 'frames, duration'],
              ['Event', 'timestamp, event, stream id, path'],
            ],
          },
        ],
      },
      {
        heading: 'Tried and dropped',
        blocks: [
          {
            kind: 'table',
            label: 'Experiments that did not make it in',
            columns: ['Attempt', 'Why it was dropped'],
            rows: [
              ['Firebase Auth', 'Latency'],
              ['WebRTC / MediaSoup', 'Integration problems'],
              ['Splunk', 'Complex setup'],
              ['Stream recording', 'Storage limits'],
              ['ML threat detection', 'Performance limits'],
            ],
          },
          {
            kind: 'text',
            text: 'Next steps: a separate stream for each video pane, lower-latency delivery over WebRTC, efficient recording and storage, and another attempt at Splunk and ML threat detection.',
          },
        ],
      },
    ],
    technologies: ['Node.js', 'Express', 'JavaScript', 'FFmpeg', 'Node Media Server', 'HLS', 'HLS.js', 'Elasticsearch', 'Kibana', 'Prometheus', 'Grafana', 'JWT', 'bcrypt'],
    repoHref: `${GITHUB}/NOC`,
  },
  {
    slug: 'gpt2-longformer-attention',
    title: 'GPT-2 vs. Longformer Attention',
    tagline: 'GPT-2 (124M) rebuilt from scratch to measure what sliding-window attention saves.',
    context: 'Language models · TensorFlow 2.10 · RTX 3060 (12 GB)',
    problem:
      'In a standard language model every word looks back at every earlier word, so training gets slow and memory-hungry as the text gets longer. Can the model look only at nearby words, train faster, and still predict text well?',
    summary:
      'The original 124M-parameter GPT-2 is rebuilt and trained from scratch, and its full self-attention is replaced with Longformer-style patterns. Every variant used the same dataset and training recipe, so the differences in speed, memory and perplexity come from the attention pattern alone.',
    icon: 'chart',
    tags: ['Machine learning', 'NLP', 'Benchmarking'],
    stats: [
      { value: '+48%', label: 'training throughput', note: 'Window 128 vs. GPT-2, 40K steps' },
      { value: '−36%', label: 'peak GPU memory', note: '6.0 GB vs. 9.4 GB' },
      { value: '53.41', label: 'validation perplexity', note: 'Window 128 after a full pass over the data' },
    ],
    sections: [
      {
        heading: 'Three attention patterns',
        blocks: [
          {
            kind: 'attention-masks',
            caption: 'Which earlier tokens each token may attend to. Schematic: one cell stands for 32 of the 1,024 tokens.',
          },
          {
            kind: 'list',
            items: [
              'Full attention: standard causal masked multi-head self-attention over a 1,024-token context.',
              'Sliding window: each token attends only to the previous 128 tokens. A 256-token window was tried in a shorter 20K-step run.',
              'Window + global: the 128-token window, plus global attention at every 128th position.',
            ],
          },
        ],
      },
      {
        heading: 'Results at 40K steps',
        blocks: [
          {
            kind: 'benchmark',
            label: 'Benchmark at 40K training steps',
            models: ['GPT-2', 'Window 128', 'Window 128 + global'],
            metrics: [
              { label: 'Validation perplexity', unit: '', better: 'lower', values: [95.1, 98.98, 100.98], decimals: 2 },
              { label: 'Training speed', unit: 'tokens/s', better: 'higher', values: [3711, 5498, 4535] },
              { label: 'Training time', unit: 'h', better: 'lower', values: [6.13, 4.14, 5.02], decimals: 2 },
              { label: 'Peak GPU memory', unit: 'GB', better: 'lower', values: [9.4, 6.0, 6.6], decimals: 1 },
            ],
            caption: 'Same data, tokenizer and training recipe for all three. The best value in each row is marked.',
          },
          {
            kind: 'text',
            text: 'The window model trains about 48% faster, uses 36% less GPU memory and finishes in 32% less time. Adding global positions keeps most of the memory saving (30% less than GPT-2), but the speed gain drops to 22%. Full attention still has the best perplexity at this point, 95.10 against 98.98 and 100.98. That gap is what the efficiency costs.',
          },
        ],
      },
      {
        heading: 'Training longer',
        blocks: [
          {
            kind: 'text',
            text: 'The Window-128 model was then trained through one complete pass over the training set. Perplexity fell 46%, from 98.98 at 40K steps to 53.41. This compares the window model with itself: GPT-2 was not trained this long, so it is not a head-to-head result.',
          },
          {
            kind: 'table',
            label: 'Window 128, full pass',
            columns: ['Measure', 'Value'],
            rows: [
              ['Training steps', '153,770'],
              ['Training tokens', '314.9M'],
              ['Validation perplexity', '53.41'],
              ['Validation loss', '3.9779'],
              ['Training speed', '5,500 tokens/s'],
              ['Peak GPU memory', '6.2 GB'],
            ],
          },
        ],
      },
      {
        heading: 'Setup',
        blocks: [
          {
            kind: 'table',
            label: 'Training setup',
            columns: ['Item', 'Detail'],
            rows: [
              ['Dataset', 'nampdn-ai/tiny-webtext, human-written text only'],
              ['Data', '314.9M training tokens, 5.57M validation tokens'],
              ['Tokenizer', 'Original GPT-2 BPE, 50,257-token vocabulary'],
              ['Software', 'TensorFlow 2.10.1, Python 3.10.11, CUDA 11.2, cuDNN 8.1.1'],
              ['Hardware', 'NVIDIA RTX 3060, 12 GB VRAM'],
            ],
          },
        ],
      },
    ],
    technologies: ['Python', 'TensorFlow', 'CUDA', 'Transformers', 'GPT-2 BPE'],
  },
  {
    slug: 'ai-firewall',
    title: 'AI Firewall Management System',
    tagline: 'A dashboard for the Linux firewall (UFW), with two-layer domain blocking and a learning threat agent.',
    context: 'Network security · Kali Linux · FastAPI + React',
    problem:
      'Linux firewall rules are managed from the command line, and one wrong rule can block the wrong traffic or lock you out of your own machine.',
    summary:
      'A web dashboard that controls a Linux firewall through UFW. It blocks domains, turns services such as HTTP, HTTPS, SSH and DNS on and off, and opens or closes ports. A reinforcement-learning agent learns to handle threats from the results of its own decisions.',
    icon: 'bolt',
    tags: ['Network security', 'Linux', 'Reinforcement learning'],
    sections: [
      {
        heading: 'Blocking a domain',
        blocks: [
          {
            kind: 'steps',
            label: 'Domain blocking',
            steps: [
              { title: 'Normalise', detail: 'example.com and www.example.com' },
              { title: '/etc/hosts', detail: 'Blocked at DNS level' },
              { title: 'UFW rules', detail: 'Blocked at firewall level' },
              { title: 'Both ways', detail: 'Inbound and outbound, IPv4 and IPv6' },
            ],
            caption: 'One request blocks the root domain and its www variant on both layers.',
          },
        ],
      },
      {
        heading: 'Learning from threats',
        blocks: [
          {
            kind: 'text',
            text: 'The AI part is reinforcement learning. The agent earns a positive reward when it correctly detects and removes a threat, and it learns from the cases it gets wrong, so its decisions improve with feedback.',
          },
        ],
      },
      {
        heading: 'Not locking yourself out',
        blocks: [
          {
            kind: 'text',
            text: 'A firewall dashboard can easily cut off its own connection. Ports the app needs cannot be blocked. Loopback traffic (127.0.0.1) is always allowed, so local servers keep working. Old rules are removed before new ones are added, so rules never pile up as duplicates. Ports are checked against 1–65535, with a warning for privileged ports below 1024.',
          },
          {
            kind: 'table',
            label: 'Protected ports',
            columns: ['Port', 'Used by'],
            rows: [
              ['22', 'SSH remote access'],
              ['8000', 'Backend API'],
              ['8080', 'Dashboard'],
            ],
          },
        ],
      },
      {
        heading: 'Security and testing',
        blocks: [
          {
            kind: 'list',
            items: [
              'Passwordless sudo is granted for UFW commands only, not for the whole system.',
              'Shell test suites cover port-validation edge cases, firewall blocking and a 19-case integration test.',
            ],
          },
        ],
      },
    ],
    technologies: ['Python', 'FastAPI', 'React', 'TypeScript', 'Vite', 'shadcn/ui', 'UFW', 'Linux', 'REST API'],
    repoHref: `${GITHUB}/cyber_sec`,
  },
  {
    slug: 'rust-bare-metal-os',
    title: 'Bare-Metal OS in Rust',
    tagline: 'Kernel pieces for a Raspberry Pi in no_std Rust: drivers, allocators and a serial shell.',
    context: 'Operating systems · no_std Rust · Raspberry Pi · QEMU',
    problem:
      'A kernel runs with nothing underneath it: no standard library, no memory allocator, and hardware that misbehaves if a register is touched the wrong way.',
    summary:
      'Core kernel components for the Raspberry Pi, written in no_std Rust, using Rust’s type system to catch hardware mistakes at compile time. Each stage adds a layer: safe access to hardware registers, then GPIO, UART and timer drivers, then a serial shell, and finally kernel memory allocators and boot-time hardware discovery.',
    icon: 'terminal',
    tags: ['Operating systems', 'Embedded', 'Rust'],
    sections: [
      {
        heading: 'Build order',
        blocks: [
          {
            kind: 'timeline',
            items: [
              {
                title: 'Foundations',
                detail: 'StackVec, a fixed-capacity vector over borrowed memory; volatile register wrappers; the TTYWrite serial tool.',
              },
              {
                title: 'Drivers and shell',
                detail: 'System timer, GPIO and UART drivers, and a serial shell that ties them together with XMODEM file transfer.',
              },
              {
                title: 'Kernel',
                detail: 'Panic handler, ATAGS parsing, bump and bin allocators, and a QEMU target that boots without the FAT32 filesystem.',
              },
            ],
          },
        ],
      },
      {
        heading: 'Letting the compiler guard the hardware',
        blocks: [
          {
            kind: 'list',
            items: [
              'The timer’s CLO and CHI registers are read-only on the BCM2837, so they are declared as ReadVolatile<u32>. Code that tries to write them does not compile.',
              'GPIO pin states are part of the type, and clients cannot make one up, so set() and clear() only exist on a pin that was configured as an output.',
              'Devices are handed out through a container that implements Drop instead of a bare &mut T, so two mutable references to one device cannot exist.',
              'StackVec::push returns a Result because its storage cannot grow. A full buffer is an error the caller must handle, not an overflow.',
            ],
          },
        ],
      },
      {
        heading: 'Testing the kernel on its own',
        blocks: [
          {
            kind: 'text',
            text: 'To test the panic handler and the allocators without the filesystem, the kernel builds without the FAT32 dependency, and a qemu-n Makefile target boots it in QEMU without an SD card image.',
          },
        ],
      },
    ],
    technologies: ['Rust (nightly)', 'no_std', 'ARM', 'Raspberry Pi', 'QEMU', 'Cargo', 'Make', 'UART', 'GPIO'],
    repoHref: `${GITHUB}/OS-rust-`,
  },
  {
    slug: 'image-captioning',
    title: 'Image Captioning: ResNet-50 vs. CLIP',
    tagline: 'Two image encoders feeding one LSTM decoder, to see how the encoder changes the captions.',
    context: 'Deep learning · PyTorch · Flickr8k',
    problem:
      'To describe a photo, a model first has to understand it. Which kind of image encoder gives the caption writer better information: a classic convolutional network or a vision transformer?',
    summary:
      'An image captioning system with two interchangeable image encoders: ResNet-50, a convolutional network, and CLIP ViT-B/32, a vision transformer. Both feed the same LSTM decoder trained on Flickr8k, so differences between the captions come from the image features.',
    icon: 'cube',
    tags: ['Computer vision', 'NLP'],
    sections: [
      {
        heading: 'Architecture',
        blocks: [
          {
            kind: 'steps',
            label: 'Captioning model',
            steps: [
              { title: 'Image' },
              { title: 'Encoder', options: ['ResNet-50 (CNN)', 'CLIP ViT-B/32'] },
              { title: 'LSTM decoder', detail: 'Shared by both models' },
              { title: 'Caption' },
            ],
          },
        ],
      },
      {
        heading: 'Implementation',
        blocks: [
          {
            kind: 'list',
            items: [
              'Flickr8k preparation: caption cleaning, train, validation and test splits, and vocabulary building.',
              'One training script per encoder, each keeping its best checkpoint.',
              'CUDA-accelerated training in PyTorch.',
              'A command-line tool that captions any image with either model, so both can be compared on the same input.',
            ],
          },
          {
            kind: 'code',
            label: 'Captioning an image with the CLIP model',
            code: `$ python -m src.caption_image --img image.jpg --model clip
=== Caption (CLIP) ===
a man in a white shirt standing in front of a <unk>`,
          },
        ],
      },
      {
        heading: 'Limitations',
        blocks: [
          {
            kind: 'list',
            items: [
              'Flickr8k is small, so captions are simple and can be biased.',
              'The decoder knows about 3,000 words. CLIP can recognise more than the decoder can name, which shows up as <unk>.',
            ],
          },
        ],
      },
    ],
    technologies: ['Python', 'PyTorch', 'Torchvision', 'ResNet-50', 'CLIP ViT-B/32', 'LSTM', 'CUDA'],
    repoHref: `${GITHUB}/image_captioning`,
  },
  {
    slug: 'cloudarmour',
    title: 'CloudArmour',
    tagline: 'Policy-as-code checks that stop insecure Terraform before it reaches AWS, Azure or GCP.',
    context: 'DevSecOps platform · Terraform · OPA/Rego',
    problem:
      'One wrong setting in cloud infrastructure code, such as a storage bucket left public, can expose data. Mistakes like that are easy to miss in code review and expensive once they are live.',
    summary:
      'CloudArmour enforces security rules on infrastructure code for AWS, Azure and GCP. The rules are written once in OPA/Rego and checked with Conftest on every pull request, so a misconfiguration fails the build instead of reaching production. A Flask dashboard shows compliance and can test a policy without deploying anything.',
    icon: 'cube',
    tags: ['Cloud security', 'DevSecOps', 'Infrastructure as code'],
    sections: [
      {
        heading: 'How a change is checked',
        blocks: [
          {
            kind: 'steps',
            label: 'Pull request checks',
            steps: [
              { title: 'Pull request', detail: 'Terraform change' },
              { title: 'Validate', detail: 'Terraform syntax and formatting' },
              { title: 'Conftest', detail: 'Checked against the OPA/Rego policies' },
              { title: 'Exceptions', detail: 'Approved deviations pass' },
              { title: 'Merge or block', detail: 'Any other violation fails the PR' },
            ],
            caption: 'GitHub Actions runs these steps on every pull request and writes a compliance report.',
          },
        ],
      },
      {
        heading: 'Policies enforced',
        blocks: [
          {
            kind: 'list',
            items: [
              'No public S3 buckets or storage containers.',
              'Encryption on every storage resource.',
              'No wildcard permissions in IAM roles.',
              'Every resource tagged with env, owner and cost-center.',
              'Network security group rules validated.',
            ],
          },
        ],
      },
      {
        heading: 'Engineering decisions',
        blocks: [
          {
            kind: 'list',
            items: [
              'Separate Terraform modules for each cloud, checked by one shared set of policies.',
              'A list of explicitly approved exceptions, so the gate can stay strict without blocking authorised work.',
              'An Azure-only mode with free-tier-safe settings and mock AWS policy tests, so the project can be developed with a single Azure account.',
            ],
          },
        ],
      },
      {
        heading: 'Dashboard',
        blocks: [
          {
            kind: 'text',
            text: 'The Flask dashboard shows compliance scores and policy violations, lists resources for each cloud and charts compliance over time. Its live policy test runs a configuration against the Rego rules and shows which ones it breaks, without a cloud deployment.',
          },
        ],
      },
    ],
    technologies: ['Python', 'Flask', 'Terraform', 'HCL', 'OPA', 'Rego', 'Conftest', 'GitHub Actions', 'AWS', 'Azure', 'GCP'],
    repoHref: `${GITHUB}/CloudArmour`,
  },
]);

export const findComputerProject = (slug: string): ComputerProject | undefined =>
  computerProjects.find((project) => project.slug === slug);

export const projectRouteFor = (slug: string): `/projects/${string}` => `/projects/${slug}`;

/** Returns the project slug for /projects/<slug> when that project exists. */
export const projectSlugForPath = (pathname: string): string | undefined => {
  const match = /^\/projects\/([a-z0-9-]+)$/.exec(pathname);
  const slug = match?.[1];
  return slug !== undefined && findComputerProject(slug) !== undefined ? slug : undefined;
};
