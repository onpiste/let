import NextLink from "next/link";

interface LinkProps {
  href?: string;
  children?: React.ReactNode;
  className?: string;
  title?: string;
  target?: string;
  rel?: string;
}

export default function Link({
  href,
  children,
  className,
  title,
  target,
  rel
}: LinkProps) {
  if (!href) {
    return null;
  }
  return (
    <NextLink
      href={href}
      className={className}
      title={title}
      target={target}
      rel={rel}
    >
      {children}
    </NextLink>
  );
}
