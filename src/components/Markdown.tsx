import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Links externos abrem noutro separador, para quem os segue não perder o post.
// Links internos (/post/…) e notas de rodapé (#…) continuam no mesmo separador.
const components: Components = {
  a: ({ node, href, ...props }) => {
    void node; // não passar o nó da AST para o DOM
    const externo = !!href && /^https?:\/\//i.test(href);
    return externo ? (
      <a href={href} target="_blank" rel="noopener noreferrer" {...props} />
    ) : (
      <a href={href} {...props} />
    );
  },
};

export function Markdown({ children, className = "artigo" }: { children: string; className?: string }) {
  return (
    <div className={className}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
