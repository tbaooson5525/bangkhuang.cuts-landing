import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorkView } from "@/components/work/work-view";
import { CATEGORIES, CATEGORY_LABEL, isCategory } from "@/lib/photos";

export const dynamicParams = false;

export function generateStaticParams() {
  return CATEGORIES.map((category) => ({ category }));
}

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category } = await params;
  if (!isCategory(category)) return {};
  return { title: CATEGORY_LABEL[category] };
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  if (!isCategory(category)) notFound();
  return <WorkView category={category} />;
}
