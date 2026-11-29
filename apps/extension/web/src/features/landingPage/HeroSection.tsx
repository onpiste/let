"use client";

// import ReactPlayer from "react-player/vimeo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { BRAND_CONFIG } from "@/config/brand.config";
import { PlayIcon } from "@radix-ui/react-icons";
import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";

const HeroSection = () => {
  const [_hasMounted, setHasMounted] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  return (
    <div className="shixin mx-auto flex w-full max-w-7xl flex-col px-4 py-10">
      {/* Hero Section - Left/Right Layout */}
      <div className="mt-0 mb-16 flex flex-col items-center gap-8 md:mt-16 md:flex-row md:items-center md:gap-12">
        {/* Right Side - Image */}
        <div className="flex-shrink-0">
          <Image
            src="/static/poster.webp"
            alt="OnPiste AI Understanding (No Selectors) One-click Info Extraction Workflow Integration Integrate with Notions and more. vs OpenAI Atlas ,Perplexity Comet and Traditional:Automa, UiPath"
            width={600}
            className="h-auto rounded-lg"
            height={450}
          />
        </div>
        {/* Left Side - Title and Buttons */}
        <div className="flex flex-1 flex-col items-center gap-12 text-center md:items-start md:text-left">
          <h1 className="flex flex-col justify-center text-4xl leading-tight md:gap-2 md:text-4xl xl:gap-4 xl:text-5xl">
            <span className="text-primary">
              Automate web workflows instantly
            </span>
          </h1>
          <div className="flex items-center justify-center gap-2 md:justify-start">
            <Button
              className="h-12 w-fit gap-3 rounded-full bg-black px-6 pr-3 text-base font-semibold text-white shadow-[0_8px_24px_rgba(0,0,0,0.25)] transition-all hover:-translate-y-0.5 hover:bg-black/90 focus-visible:ring-2 focus-visible:ring-black/60"
              onClick={() =>
                window.open(BRAND_CONFIG.url.chromeExtension, "_blank")
              }
            >
              <span>Install Extension</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-black">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </Button>
            <br />
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
              <DialogTrigger asChild>
                <Button className="w-fit rounded-md" variant="ghost">
                  <span className="text-base font-semibold">Watch Demo</span>
                  <PlayIcon />
                </Button>
              </DialogTrigger>
              <DialogContent className="data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 max-w-5xl overflow-hidden rounded-lg border-0 bg-black p-0 lg:max-w-7xl">
                <div className="relative aspect-video">
                  <Image
                    src="/static/transparent.png"
                    alt="Video cover"
                    fill
                    className="object-cover"
                    priority
                  />
                  {/* {hasMounted && isModalOpen && (
                    <div className="absolute inset-0">
                      <ReactPlayer
                        url="https://vimeo.com/1074789727"
                        width="100%"
                        height="100%"
                        controls={true}
                        playing={true}
                        muted={false}
                        style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: "100%",
                          height: "100%",
                        }}
                        config={{
                          playerOptions: {
                            badge: 0,
                            transparent: true,
                            controls: true,
                          },
                        }}
                      />
                    </div>
                  )} */}
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>

      {/* Video Section */}
      {/* <div className="w-full aspect-video relative flex items-center justify-center rounded-xl overflow-hidden bg-blue-100 max-w-7xl mx-auto shadow-sm">
        <Image
          src="/static/transparent.png"
          alt="Video cover"
          fill
          className="object-cover"
          priority
        />
        {hasMounted && (
          <div className="absolute inset-0">
            <ReactPlayer
              url="https://vimeo.com/1074789727"
              width="100%"
              height="100%"
              controls={false}
              playing={true}
              muted={true}
              loop={true}
              playsinline={true}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
              }}
              config={{
                playerOptions: {
                  background: 1,
                  transparent: true,
                  autopause: 0,
                  controls: false,
                },
              }}
            />
          </div>
        )}
      </div> */}
    </div>
  );
};

export default HeroSection;
