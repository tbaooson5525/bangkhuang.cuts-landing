import { TransitionLink } from "@/components/transition-link";

export default function NotFound() {
  return (
    <div className="p-404">
      <h1 className="fs-xl">404</h1>
      <p className="fs-s">This page could not be found.</p>
      <TransitionLink href="/" className="fs-s c-link__text">
        Go to Index
      </TransitionLink>
    </div>
  );
}
