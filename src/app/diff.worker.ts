import { compare } from "./compare";

self.onmessage = ({ data }) => {
  self.postMessage(compare(data, data.summary));
};
