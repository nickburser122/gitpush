import { compare } from "../core/diff";

self.onmessage = ({ data }) => {
  self.postMessage(compare(data, data.summary));
};
