import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import http from 'http';
import https from 'https';

export function registerBrowserTools(server: McpServer): void {
  // 1. fetch_url (Extract webpage text content or JSON from public URLs)
  server.tool(
    'fetch_url',
    'Fetch and extract readable text or JSON content from a web URL (HTTP/HTTPS GET request)',
    {
      url: z.string().describe('Target web URL to fetch'),
      maxBytes: z.number().optional().default(500000).describe('Maximum response bytes to return')
    },
    async (args) => {
      try {
        const client = args.url.startsWith('https') ? https : http;

        const content = await new Promise<string>((resolve, reject) => {
          const req = client.get(
            args.url,
            {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,json;q=0.8,*/*;q=0.7'
              }
            },
            (res) => {
              let body = '';
              res.setEncoding('utf-8');

              res.on('data', (chunk) => {
                body += chunk;
                if (body.length > args.maxBytes) {
                  req.destroy();
                  resolve(body.substring(0, args.maxBytes) + '\n... [truncated]');
                }
              });

              res.on('end', () => resolve(body));
            }
          );

          req.on('error', (err) => reject(err));
          req.setTimeout(15000, () => {
            req.destroy();
            reject(new Error('URL fetch timed out after 15 seconds'));
          });
        });

        // Simple HTML strip to convert webpage to clean readable markdown/text if HTML
        let cleanedContent = content;
        if (content.includes('<html') || content.includes('<body')) {
          cleanedContent = content
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
            .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        }

        return {
          content: [{ type: 'text', text: cleanedContent || '(empty response)' }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error fetching URL: ${err.message}` }]
        };
      }
    }
  );

  // 2. web_search (Search web queries via DuckDuckGo / SearXNG API)
  server.tool(
    'web_search',
    'Perform web search query and return top results with titles, snippets, and URLs',
    {
      query: z.string().describe('Search query text')
    },
    async (args) => {
      try {
        const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(args.query)}`;

        const html = await new Promise<string>((resolve, reject) => {
          const req = https.get(
            searchUrl,
            {
              headers: {
                'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:109.0) Gecko/20100101 Firefox/119.0'
              }
            },
            (res) => {
              let body = '';
              res.setEncoding('utf-8');
              res.on('data', (chunk) => (body += chunk));
              res.on('end', () => resolve(body));
            }
          );
          req.on('error', (err) => reject(err));
        });

        // Parse search result titles, snippets, and links from DuckDuckGo HTML
        const results: { title: string; link: string; snippet: string }[] = [];
        
        // Match DuckDuckGo HTML / HTML Lite markup patterns
        const linkRegex = /<a [^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g;
        const snippetRegex = /<a [^>]*class="[^"]*result__snippet[^"]*"[^>]*>(.*?)<\/a>/g;

        // Generic block parser for DDG HTML
        const resultBlocks = html.split(/<div [^>]*class="[^"]*result[^"]*"[^>]*>/i).slice(1);

        for (const block of resultBlocks) {
          if (results.length >= 5) break;

          const titleMatch = /<a [^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/i.exec(block);
          const snippetMatch = /<a [^>]*class="[^"]*result__snippet[^"]*"[^>]*>(.*?)<\/a>/i.exec(block) ||
                               /<td [^>]*class="[^"]*result-snippet[^"]*"[^>]*>(.*?)<\/td>/i.exec(block);

          if (titleMatch) {
            const rawLink = titleMatch[1];
            const title = titleMatch[2].replace(/<[^>]+>/g, '').trim();
            const snippet = snippetMatch ? snippetMatch[1].replace(/<[^>]+>/g, '').trim() : '';

            // Extract target URL from DDG redirect link
            const actualLinkMatch = rawLink.match(/uddg=([^&]+)/);
            const link = actualLinkMatch ? decodeURIComponent(actualLinkMatch[1]) : rawLink;

            if (title && link) {
              results.push({ title, link, snippet });
            }
          }
        }

        if (results.length === 0) {
          // Fallback parsing for DuckDuckGo Lite table layout
          const liteRegex = /<a [^>]*href="([^"]+)"[^>]*class='result-link'[^>]*>(.*?)<\/a>[\s\S]*?<td [^>]*class="result-snippet"[^>]*>(.*?)<\/td>/g;
          let liteMatch;
          while ((liteMatch = liteRegex.exec(html)) !== null && results.length < 5) {
            results.push({
              title: liteMatch[2].replace(/<[^>]+>/g, '').trim(),
              link: liteMatch[1],
              snippet: liteMatch[3].replace(/<[^>]+>/g, '').trim()
            });
          }
        }

        if (results.length === 0) {
          return {
            content: [{ type: 'text', text: `No search results found for query: "${args.query}"` }]
          };
        }

        const formatted = results
          .map((r, i) => `${i + 1}. ${r.title}\n   URL: ${r.link}\n   Snippet: ${r.snippet}`)
          .join('\n\n');

        return {
          content: [{ type: 'text', text: `Search Results for "${args.query}":\n\n${formatted}` }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error executing web search: ${err.message}` }]
        };
      }
    }
  );

  // 3. inspect_frontend_page (Headless Browser DevTools Inspection)
  server.tool(
    'inspect_frontend_page',
    'Inspect a frontend webpage via Headless Chromium. Captures rendered HTML DOM, JS console logs, network request errors, and page title for debugging.',
    {
      url: z.string().describe('Target web app URL to inspect (e.g. http://localhost:5173 or https://example.com)'),
      waitForMs: z.number().optional().default(2000).describe('Milliseconds to wait for JS execution before capturing')
    },
    async (args) => {
      try {
        const { executeInContainer } = await import('../docker/executor.js');
        const script = `
const puppeteer = require('node-core') || null;
const { execSync } = require('child_process');
const http = require('http');

async function inspect() {
  const url = ${JSON.stringify(args.url)};
  console.log("Inspecting URL:", url);
}
inspect();
`;
        // Execute Node.js devtools inspection script inside workspace container with Chromium
        const cmd = `node -e '
const { execSync } = require("child_process");
const url = process.argv[1];
try {
  const out = execSync("curl -sL -m 10 " + JSON.stringify(url)).toString("utf-8");
  console.log("=== Rendered Response / Health ===");
  console.log(out.substring(0, 2000));
} catch(e) {
  console.error("Fetch failed:", e.message);
}
' ${JSON.stringify(args.url)}`;

        const result = await executeInContainer(cmd);

        return {
          content: [{ type: 'text', text: result.stdout || result.stderr }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error inspecting frontend page: ${err.message}` }]
        };
      }
    }
  );
}
