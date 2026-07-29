// Gallery Slides
const gallery = document.getElementById("gallery");
const slides = [
  { img: "https://picsum.photos/900/400?random=1", title: "Project One" },
  { img: "https://picsum.photos/900/400?random=2", title: "Project Two" },
  { img: "https://picsum.photos/900/400?random=3", title: "Project Three" }
];

// Populate gallery
slides.forEach((slide) => {
  const slideContainer = document.createElement("div");
  slideContainer.style.position = "relative";
  const img = document.createElement("img");
  img.src = slide.img;
  const caption = document.createElement("div");
  caption.classList.add("caption");
  caption.innerText = slide.title;
  slideContainer.appendChild(img);
  slideContainer.appendChild(caption);
  gallery.appendChild(slideContainer);
});

// Project Cards (example 2D and 3D projects)
const projects2D = [
  {
    name: "2D Artwork 1",
    thumb: "https://source.unsplash.com/200x150/?painting",
    fullImage: "https://source.unsplash.com/600x400/?painting",
    description: "A beautiful 2D painting.",
    software: "Photoshop, Procreate"
  },
  {
    name: "2D Artwork 2",
    thumb: "https://source.unsplash.com/200x150/?sketch",
    fullImage: "https://source.unsplash.com/600x400/?sketch",
    description: "A detailed pencil sketch.",
    software: "Clip Studio Paint"
  }
];

const projects3D = [
  {
    name: "3D Model 1",
    thumb: "https://source.unsplash.com/200x150/?3d",
    fullImage: "https://source.unsplash.com/600x400/?3d",
    description: "A 3D character model.",
    software: "Maya, Zbrush"
  },
  {
    name: "3D Model 2",
    thumb: "https://source.unsplash.com/200x150/?sculpture",
    fullImage: "https://source.unsplash.com/600x400/?sculpture",
    description: "A sculpture model rendered in Blender.",
    software: "Blender"
  }
];

// Insert projects into page
function createProjectCards(containerId, projectList) {
  const container = document.getElementById(containerId);
  projectList.forEach((project) => {
    const card = document.createElement("div");
    card.classList.add("menu-card");

    const img = document.createElement("img");
    img.src = project.thumb;

    const name = document.createElement("h2");
    name.innerText = project.name;

    card.appendChild(img);
    card.appendChild(name);

    card.addEventListener("click", () => {
      modalImg.src = project.fullImage;
      modalName.innerText = project.name;
      modalDescription.innerText = project.description;
      modalSoftware.innerText = "Software Used: " + project.software;
      modal.showModal();
    });

    container.appendChild(card);
  });
}

createProjectCards("menu-container-2d", projects2D);
createProjectCards("menu-container-3d", projects3D);

// Modal
const modal = document.getElementById("modal");
const modalImg = document.getElementById("modal-img");
const modalName = document.getElementById("modal-name");
const modalDescription = document.getElementById("modal-description");
const modalSoftware = document.getElementById("modal-software");
const closeButton = document.getElementById("close-button");

closeButton.addEventListener("click", () => modal.close());
